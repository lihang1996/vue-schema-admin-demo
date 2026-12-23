<script setup lang="ts">
import { computed, ref } from 'vue'
import { RequestError, usePanel } from '@lh199.123/vue-schema-admin/pages'
import type { Product } from '../api/product'
import { forget, isVerified, markVerified, pendingFor, type Pending, type Receipt } from './operations'

interface Entry {
  id: string
  operation: string
  delta: number
  before: number
  after: number
  version: number
  reason: string
  user: { name: string }
  at: string
}

/**
 * 详情页侧列：库存条（门槛刻度）、低库存计数、待核实的调整、最近流水。
 * 查询键都在商品资源下，库存调整完成后随详情一起重新读取。
 */
const panel = usePanel<Product>()
const id = computed(() => panel.recordId ?? '')
const ledger = panel.useQuery(
  () => ['ledger', id.value],
  (ctx) => ctx.request<{ stock: number; threshold: number; entries: Entry[] }>({ url: `products/${encodeURIComponent(id.value)}/ledger`, signal: ctx.signal }),
)
const low = panel.useQuery(
  () => ['low-stock'],
  (ctx) => ctx.request<{ threshold: number; count: number }>({ url: 'stats/low-stock', signal: ctx.signal }),
)

const data = computed(() => ledger.state.value.data ?? null)
const workspace = computed(() => panel.session.state.workspace)
/** 每次重读流水后刷新待核实列表（sessionStorage 不是响应式的）。 */
const tick = ref(0)
const pending = computed<Pending[]>(() => (void tick.value, void data.value, pendingFor(workspace.value?.id ?? '', id.value)))
const verifying = ref<string | null>(null)
const verifyError = ref<string | null>(null)

const scale = computed(() => (data.value ? Math.max(data.value.threshold * 2, data.value.stock, 1) : 1))
const below = computed(() => (data.value ? data.value.stock < data.value.threshold : false))
const time = new Intl.DateTimeFormat(panel.config.locale, { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: panel.config.timeZone })
const signed = (n: number) => (n > 0 ? `+${String(n)}` : `−${String(-n)}`)

async function verify(item: Pending): Promise<void> {
  verifying.value = item.operation
  verifyError.value = null
  try {
    const receipt = await panel.request<Receipt>({ url: `operations/${encodeURIComponent(item.operation)}` })
    forget(item.operation)
    markVerified(item.operation)
    panel.notify(`已核实：调整已生效，${id.value} 库存 ${String(receipt.stock)} 件（版本 ${receipt.version}）`, 'success', item.operation)
  } catch (error) {
    if (error instanceof RequestError && error.kind === 'not-found') {
      forget(item.operation)
      panel.notify('已核实：这次调整没有生效，库存没有变化', 'warning', item.operation)
    } else {
      verifyError.value = `暂时无法核实：${error instanceof Error ? error.message : String(error)}`
    }
  } finally {
    verifying.value = null
    tick.value += 1
    panel.invalidate()
  }
}
</script>

<template>
  <div class="ledger">
    <section class="ledger__stock" aria-labelledby="ledger-stock">
      <h2 id="ledger-stock" class="ledger__title">库存</h2>
      <template v-if="data">
        <div class="ledger__figure">
          <span class="ledger__big vsa-num" :class="{ 'is-danger': data.stock === 0 }">{{ data.stock }}</span>
          <span class="ledger__unit">件 · 门槛 <span class="vsa-num">{{ data.threshold }}</span></span>
        </div>
        <div
          class="ledger__bar"
          role="img"
          :aria-label="`可用库存 ${data.stock} 件，低库存门槛 ${data.threshold} 件${below ? '，已低于门槛' : ''}`"
        >
          <span class="ledger__fill" :class="{ 'is-low': below }" :style="{ width: `${Math.min(100, (data.stock / scale) * 100)}%` }" />
          <span class="ledger__tick" :style="{ left: `${(data.threshold / scale) * 100}%` }" />
        </div>
      </template>
      <span v-else class="vsa-skeleton" />
      <p v-if="low.state.value.data" class="ledger__count">
        {{ workspace?.label }}低库存启用商品 <strong class="vsa-num">{{ low.state.value.data.count }}</strong> 件
      </p>
    </section>

    <section v-if="pending.length > 0" class="ledger__pending" aria-labelledby="ledger-pending">
      <h2 id="ledger-pending" class="ledger__title">待核实</h2>
      <p class="ledger__note">这些调整已提交但没有收到答复，系统没有重试。按操作标识向服务端查询结果：</p>
      <ul class="ledger__list">
        <li v-for="item in pending" :key="item.operation" class="ledger__pending-item">
          <span><span class="vsa-num">{{ signed(item.delta) }}</span> · {{ item.reason }}</span>
          <span class="ledger__op vsa-num">{{ item.operation }}</span>
          <button type="button" class="vsa-btn vsa-btn--outline vsa-btn--small" :disabled="verifying === item.operation" @click="verify(item)">
            {{ verifying === item.operation ? '核实中…' : '重新核实' }}
          </button>
        </li>
      </ul>
      <p v-if="verifyError" class="ledger__error" role="alert">{{ verifyError }}</p>
    </section>

    <section aria-labelledby="ledger-entries">
      <h2 id="ledger-entries" class="ledger__title">库存流水</h2>
      <p v-if="ledger.state.value.status === 'error'" class="ledger__error" role="alert">
        流水没有加载出来。<button type="button" class="vsa-notice__action" @click="ledger.refetch()">重试</button>
      </p>
      <p v-else-if="data && data.entries.length === 0" class="ledger__note">还没有库存变动。</p>
      <ol v-else-if="data" class="ledger__list">
        <li v-for="entry in data.entries" :key="entry.id" class="ledger__entry">
          <div class="ledger__row">
            <span class="ledger__delta vsa-num" :class="entry.delta < 0 ? 'is-out' : 'is-in'">{{ signed(entry.delta) }}</span>
            <span class="vsa-num">{{ entry.before }} → {{ entry.after }}</span>
            <span class="ledger__version vsa-num">版本 {{ entry.version }}</span>
            <span v-if="isVerified(entry.operation)" class="vsa-tag vsa-tag--success">已核实</span>
          </div>
          <div class="ledger__meta">{{ entry.reason }} · {{ entry.user.name }} · <time :datetime="entry.at">{{ time.format(new Date(entry.at)) }}</time></div>
        </li>
      </ol>
      <span v-else class="vsa-skeleton" />
    </section>
  </div>
</template>

<style scoped>
.ledger {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.ledger__title {
  margin: 0 0 10px;
  font-size: 15px;
  font-weight: 600;
}

.ledger__figure {
  display: flex;
  align-items: baseline;
  gap: 8px;
}

.ledger__big {
  font-size: 32px;
  font-weight: 700;
  line-height: 1.1;
}

.ledger__big.is-danger {
  color: var(--vsa-danger);
}

.ledger__unit,
.ledger__note,
.ledger__meta,
.ledger__version,
.ledger__op {
  color: var(--vsa-text-2);
  font-size: 13px;
}

.ledger__bar {
  position: relative;
  height: 6px;
  margin: 12px 0 8px;
  border-radius: 3px;
  background: var(--vsa-sunken);
}

.ledger__fill {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 3px;
  background: var(--vsa-text);
}

.ledger__fill.is-low {
  background: var(--vsa-warning-bar);
}

.ledger__tick {
  position: absolute;
  top: -4px;
  width: 2px;
  height: 14px;
  margin-left: -1px;
  background: var(--vsa-text);
}

.ledger__count {
  margin: 0;
  font-size: 13px;
}

.ledger__list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.ledger__entry,
.ledger__pending-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 12px 0;
  border-top: 1px solid var(--vsa-divider);
}

.ledger__pending-item {
  align-items: flex-start;
}

.ledger__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.ledger__delta {
  min-width: 44px;
  font-weight: 700;
}

.ledger__delta.is-out {
  color: var(--vsa-danger);
}

.ledger__delta.is-in {
  color: var(--vsa-success);
}

.ledger__op {
  overflow-wrap: anywhere;
}

.ledger__error {
  margin: 8px 0 0;
  color: var(--vsa-danger);
  font-size: 13px;
}
</style>
