<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RequestError, usePanel } from '@lh199.123/vue-schema-admin/pages'
import { STOCK_CHECK, type LedgerEntry, type Product } from '../../shared/contract.ts'
import { alertsOf, call, ledgerOf, receiptOf, workspaceHeaders } from '../lib/api.ts'
import { operationHistory, pendingVersion, type PendingOperation } from '../lib/pending.ts'
import StockBar from './stock-bar.vue'

/**
 * 详情页侧列（ui-design §6「C · 商品详情」）：库存与低库存计数、结果未确认的操作、库存流水。
 * 在对话框里选了「稍后处理」的操作留在这里，可以随时按原操作标识重新核实；核实过的在流水里标出「已核实」。
 */
defineProps<{ resourceId: string; recordId: string | null }>()

const panel = usePanel<Product>()
const { forgetPending, markVerified, pendingFor, verifiedOperations } = operationHistory(panel.session.state.user?.id ?? '', panel.session.state.workspace?.id ?? '')

const workspace = computed(() => panel.session.state.workspace?.id ?? null)
const record = computed(() => panel.record.value)
const low = computed(() => record.value !== null && record.value.stock > 0 && record.value.stock < STOCK_CHECK.threshold)

const alerts = panel.useQuery(
  () => ['alerts', STOCK_CHECK.threshold],
  (ctx) => call(ctx.request, { url: 'v1/stock-alerts', query: { threshold: STOCK_CHECK.threshold }, headers: workspaceHeaders(ctx.workspace), signal: ctx.signal }, alertsOf),
)
const ledger = panel.useQuery(
  () => ['ledger', panel.recordId],
  (ctx) => call(ctx.request, { url: `v1/products/${encodeURIComponent(panel.recordId ?? '')}/ledger`, headers: workspaceHeaders(ctx.workspace), signal: ctx.signal }, ledgerOf),
)
const entries = computed(() => ledger.state.value.data ?? [])
const count = computed(() => alerts.state.value.data?.count ?? null)

const pending = ref<PendingOperation[]>(pendingFor(workspace.value, panel.recordId))
const verified = ref<ReadonlySet<string>>(verifiedOperations())
const busy = ref(false)
const note = ref<{ text: string; tone: 'warning' | 'danger' } | null>(null)

function refreshPending(): void {
  pending.value = pendingFor(workspace.value, panel.recordId)
  verified.value = verifiedOperations()
}

// 待核实的记录增加或移除时（包括在调整库存对话框里选了「稍后处理」），以及流水被重新读取后，同步刷新提醒与「已核实」标记。
watch([pendingVersion, () => ledger.state.value.updatedAt], () => refreshPending(), { flush: 'sync' })

const time = (iso: string): string =>
  new Intl.DateTimeFormat(panel.config.locale, { timeZone: panel.config.timeZone, month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

/** 与调整库存面板同一个核实流程：只按原操作标识查回执，不重放。 */
async function verifyPending(entry: PendingOperation): Promise<void> {
  if (busy.value) return
  busy.value = true
  note.value = null
  try {
    const receipt = await call(panel.request, { url: `v1/operations/${encodeURIComponent(entry.operation)}`, headers: workspaceHeaders(workspace.value) }, receiptOf)
    markVerified(receipt.operation)
    forgetPending(receipt.operation)
    refreshPending()
    panel.invalidate()
    panel.notify(`已核实：库存 ${String(receipt.result.before)} → ${String(receipt.result.after)} 件（版本 ${String(receipt.result.version)}）`, 'success', receipt.operation)
  } catch (error) {
    note.value =
      error instanceof RequestError && error.kind === 'not-found'
        ? { text: '服务端没有这次操作的记录，原请求可能仍在处理，请稍后再次核实。', tone: 'warning' }
        : { text: `没能核实：${error instanceof RequestError ? error.message : '请稍后再试'}`, tone: 'danger' }
  } finally {
    busy.value = false
  }
}

/** 只移走这条提醒，不向服务端提交任何东西。 */
function dismiss(entry: PendingOperation): void {
  forgetPending(entry.operation)
  refreshPending()
}
</script>

<template>
  <div class="ledger">
    <section class="ledger__block" aria-labelledby="ledger-stock">
      <h2 id="ledger-stock" class="ledger__title">库存</h2>
      <template v-if="record">
        <StockBar :value="record.stock" />
        <p class="ledger__line" role="status">
          <span class="vsa-num ledger__num" :class="{ 'is-low': low }">{{ record.stock }}</span> 件
          <template v-if="record.stock === 0">，缺货</template>
          <template v-else-if="low">，低于门槛 {{ STOCK_CHECK.threshold }}</template>
        </p>
        <p v-if="count !== null" class="ledger__hint">
          本工作区启用且低于门槛 {{ STOCK_CHECK.threshold }} 的商品：<span class="vsa-num">{{ count }}</span> 个
        </p>
        <p v-if="record.stockUpdatedAt" class="ledger__hint">库存更新于 <time class="vsa-num" :datetime="record.stockUpdatedAt">{{ time(record.stockUpdatedAt) }}</time></p>
      </template>
    </section>

    <section v-if="pending.length > 0" class="ledger__block" aria-labelledby="ledger-pending">
      <h2 id="ledger-pending" class="ledger__title">
        结果未确认 <span class="vsa-tag vsa-tag--warning vsa-num">{{ pending.length }}</span>
      </h2>
      <div v-if="note" class="vsa-notice ledger__note" :class="note.tone === 'danger' ? 'vsa-notice--danger' : 'vsa-notice--warning'" role="status">{{ note.text }}</div>
      <ul class="ledger__list">
        <li v-for="entry in pending" :key="entry.operation" class="ledger__row">
          <div class="ledger__main">
            <span class="ledger__what">{{ entry.request.direction === 'decrease' ? '减少' : '增加' }} <span class="vsa-num">{{ entry.request.quantity }}</span> 件 · {{ entry.request.reason }}</span>
            <span class="ledger__meta vsa-num">操作 {{ entry.operation }}</span>
          </div>
          <span class="ledger__actions">
            <button type="button" class="vsa-btn vsa-btn--small vsa-btn--outline" :disabled="busy" @click="verifyPending(entry)">重新核实</button>
            <button type="button" class="vsa-btn vsa-btn--small vsa-btn--quiet" :disabled="busy" @click="dismiss(entry)">不再提示</button>
          </span>
        </li>
      </ul>
    </section>

    <section class="ledger__block" aria-labelledby="ledger-list">
      <h2 id="ledger-list" class="ledger__title">库存流水</h2>
      <p v-if="ledger.state.value.status === 'loading' && entries.length === 0" class="ledger__hint" role="status">正在读取…</p>
      <p v-else-if="ledger.state.value.status === 'error'" class="ledger__hint" role="alert">
        流水没有加载出来，显示的可能是旧数据。
        <button type="button" class="vsa-notice__action" @click="ledger.refetch()">重试</button>
      </p>
      <p v-else-if="entries.length === 0" class="ledger__hint">还没有库存流水。</p>
      <ol v-else class="ledger__list">
        <li v-for="entry in entries" :key="entry.id" class="ledger__row">
          <div class="ledger__main">
            <span class="ledger__what">
              {{ entry.direction === 'decrease' ? '减少' : '增加' }} <span class="vsa-num">{{ entry.quantity }}</span> 件
              <span class="vsa-num ledger__delta">{{ entry.before }} → {{ entry.after }}</span>
              <span v-if="verified.has(entry.operation)" class="vsa-tag vsa-tag--success">已核实</span>
            </span>
            <span class="ledger__meta">{{ entry.reason }} · {{ entry.by }} · <time class="vsa-num" :datetime="entry.at">{{ time(entry.at) }}</time></span>
          </div>
          <span class="ledger__version vsa-num">版本 {{ entry.version }}</span>
        </li>
      </ol>
    </section>
  </div>
</template>

<style scoped>
.ledger {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.ledger__title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  color: var(--vsa-text-2);
  font-size: 12px;
  font-weight: 600;
}

.ledger__line {
  margin: 8px 0 0;
  font-size: 13px;
}

.ledger__num {
  color: var(--vsa-text);
  font-size: 20px;
  font-weight: 700;
}

.ledger__num.is-low {
  color: var(--vsa-warning);
}

.ledger__hint {
  margin: 6px 0 0;
  color: var(--vsa-text-2);
  font-size: 12px;
}

.ledger__note {
  margin-bottom: 8px;
}

.ledger__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.ledger__row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-top: 1px solid var(--vsa-divider);
}

.ledger__main {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.ledger__what {
  color: var(--vsa-text);
  font-size: 13px;
}

.ledger__delta {
  font-weight: 600;
}

.ledger__meta {
  color: var(--vsa-text-2);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.ledger__version {
  flex-shrink: 0;
  color: var(--vsa-text-2);
  font-size: 12px;
}

.ledger__actions {
  display: flex;
  flex-shrink: 0;
  gap: 4px;
}
</style>
