<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { PanelFooter, RequestError, usePanel } from '@lh199.123/vue-schema-admin/pages'
import type { Product } from '../api/product'
import { forget, markVerified, remember, type Receipt } from './operations'

/**
 * 调整库存（ui-design §8 第 6、8 条）：先预览「12 → 9」，确认按钮写明结果；提交中锁定表单。
 * - 版本冲突（409）：换成最新库存重新预览，保留数量与原因，让用户按新值再确认；
 * - 结果未知（断网、超时）：不重放，显示操作标识，「重新核实」按原标识查回执；
 * - 查不到回执：说明没有生效，可以重新提交（新的操作标识）。
 */
const panel = usePanel<Product>()
const uid = useId()
type Phase = 'edit' | 'submitting' | 'unknown' | 'verifying'

const direction = ref<'decrease' | 'increase'>('decrease')
const quantity = ref<number | ''>('')
const reason = ref('')
const phase = ref<Phase>('edit')
const notice = ref<{ tone: 'warning' | 'danger' | 'info'; text: string } | null>(null)
const quantityError = ref<string | null>(null)
const operation = ref<string | null>(null)
/** 冲突后改用服务端给的最新库存与版本；为 null 时跟随对话框读取的记录。 */
const latest = ref<{ stock: number; version: string } | null>(null)

const id = computed(() => panel.recordId ?? '')
const current = computed(() => latest.value ?? { stock: panel.record.value?.stock ?? 0, version: panel.version.value ?? '' })
const amount = computed(() => (typeof quantity.value === 'number' && Number.isInteger(quantity.value) && quantity.value > 0 ? quantity.value : null))
const delta = computed(() => (amount.value === null ? 0 : direction.value === 'decrease' ? -amount.value : amount.value))
const after = computed(() => current.value.stock + delta.value)
const short = computed(() => after.value < 0)
const valid = computed(() => amount.value !== null && !short.value && reason.value.trim().length >= 2)
const locked = computed(() => phase.value !== 'edit')
const verb = computed(() => (direction.value === 'decrease' ? '减少' : '增加'))
const confirmLabel = computed(() => (amount.value === null ? '确认调整' : `确认${verb.value} ${String(amount.value)} 件`))

function fail(error: unknown): string {
  if (error instanceof RequestError) return `${error.message}（请求 ${error.requestId}）`
  return error instanceof Error ? error.message : String(error)
}

async function submit(): Promise<void> {
  if (!valid.value || locked.value) return
  const ctx = panel.writeContext()
  const body = { delta: delta.value, reason: reason.value.trim(), version: current.value.version }
  operation.value = ctx.operation
  phase.value = 'submitting'
  notice.value = null
  quantityError.value = null
  panel.setBusy(true)
  // 先登记再发送：即使页面在等待中被关掉，侧列也能按这个标识核实。
  remember({ operation: ctx.operation, workspace: ctx.workspace ?? '', productId: id.value, delta: body.delta, reason: body.reason, at: new Date().toISOString() })
  try {
    const receipt = await ctx.request<Receipt>({ method: 'POST', url: `products/${encodeURIComponent(id.value)}/adjustments`, body, operation: ctx.operation })
    forget(ctx.operation)
    panel.setBusy(false)
    panel.done({ message: `${id.value} 库存已调整为 ${String(receipt.stock)} 件（版本 ${receipt.version}）`, operation: ctx.operation })
  } catch (error) {
    panel.setBusy(false)
    if (error instanceof RequestError && error.kind === 'unknown-result') {
      phase.value = 'unknown'
      return
    }
    forget(ctx.operation)
    operation.value = null
    phase.value = 'edit'
    if (error instanceof RequestError && error.kind === 'conflict') {
      const fresh = (error.detail as { latest?: { stock: number; version: string } } | undefined)?.latest
      if (fresh) latest.value = fresh
      notice.value = {
        tone: 'warning',
        text: fresh
          ? `库存已被他人调整：现在是 ${String(fresh.stock)} 件（版本 ${fresh.version}）。你填写的调整保留着，请按最新库存核对后再确认。`
          : '库存已被他人调整，请关闭后重新打开。',
      }
      panel.invalidate()
      return
    }
    if (error instanceof RequestError && error.kind === 'validation' && error.fields.length > 0) {
      quantityError.value = error.fields[0]?.message ?? error.message
      return
    }
    notice.value = { tone: 'danger', text: fail(error) }
  }
}

async function verify(): Promise<void> {
  const op = operation.value
  if (!op) return
  phase.value = 'verifying'
  notice.value = null
  panel.setBusy(true)
  try {
    const receipt = await panel.request<Receipt>({ url: `operations/${encodeURIComponent(op)}` })
    forget(op)
    markVerified(op)
    panel.setBusy(false)
    panel.done({ message: `已核实：调整已生效，${id.value} 库存 ${String(receipt.stock)} 件（版本 ${receipt.version}）`, operation: op })
  } catch (error) {
    panel.setBusy(false)
    if (error instanceof RequestError && error.kind === 'not-found') {
      forget(op)
      operation.value = null
      latest.value = null
      phase.value = 'edit'
      notice.value = { tone: 'info', text: '已核实：这次调整没有生效，库存没有变化。确认无误后可以重新提交。' }
      panel.invalidate()
      return
    }
    phase.value = 'unknown'
    notice.value = { tone: 'danger', text: `暂时无法核实：${fail(error)}。没有重新提交，请稍后再核实。` }
  }
}
</script>

<template>
  <form class="adjust" novalidate @submit.prevent="submit">
    <div v-if="phase === 'unknown' || phase === 'verifying'" class="vsa-notice vsa-notice--warning" role="status">
      <div>
        <strong>结果尚未确认</strong>：请求已发出，但没有收到服务端的答复。系统没有自动重试，库存不会被重复调整。<br />
        操作标识 <span class="vsa-num">{{ operation }}</span>
      </div>
    </div>
    <div v-if="notice" class="vsa-notice" :class="`vsa-notice--${notice.tone}`" role="alert">{{ notice.text }}</div>

    <fieldset class="adjust__fields" :disabled="locked">
      <legend class="vsa-visually-hidden">调整内容</legend>
      <div class="vsa-field">
        <span :id="`${uid}-dir`" class="vsa-field__label">方向</span>
        <div class="vsa-segment" role="radiogroup" :aria-labelledby="`${uid}-dir`">
          <label class="vsa-choice" :class="{ 'is-on': direction === 'decrease' }"><input v-model="direction" type="radio" value="decrease" />减少</label>
          <label class="vsa-choice" :class="{ 'is-on': direction === 'increase' }"><input v-model="direction" type="radio" value="increase" />增加</label>
        </div>
      </div>
      <div class="vsa-field">
        <label :for="`${uid}-qty`" class="vsa-field__label">数量（件）<span class="vsa-field__required" aria-hidden="true">*</span></label>
        <input
          :id="`${uid}-qty`"
          v-model.number="quantity"
          class="vsa-input vsa-num"
          type="number"
          inputmode="numeric"
          min="1"
          step="1"
          required
          data-autofocus
          :aria-invalid="short || quantityError ? true : undefined"
          :aria-describedby="`${uid}-qty-msg`"
        />
        <span :id="`${uid}-qty-msg`" class="vsa-field__error" role="status">{{ quantityError ?? (short ? `当前只有 ${current.stock} 件，最多减少 ${current.stock} 件` : '') }}</span>
      </div>
      <div class="vsa-field">
        <label :for="`${uid}-reason`" class="vsa-field__label">原因<span class="vsa-field__required" aria-hidden="true">*</span></label>
        <input :id="`${uid}-reason`" v-model="reason" class="vsa-input" maxlength="60" placeholder="例如：盘点差异、临期报损、门店调拨" required />
      </div>
    </fieldset>

    <div class="adjust__preview" aria-live="polite">
      <div class="adjust__side">
        <span class="adjust__label">当前</span>
        <span class="adjust__num vsa-num">{{ current.stock }}</span>
      </div>
      <svg class="adjust__arrow" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
      <div class="adjust__side">
        <span class="adjust__label">调整后</span>
        <span class="adjust__num vsa-num" :class="{ 'is-danger': short || after === 0 }">{{ amount === null ? '—' : after }}</span>
      </div>
      <span class="adjust__version vsa-num">按版本 {{ current.version }} 提交</span>
    </div>
    <p class="adjust__hint">确认前库存不会变化；提交后写入流水，可在详情页侧列查看。</p>

    <PanelFooter>
      <button type="button" class="vsa-btn vsa-btn--quiet" :disabled="phase === 'submitting' || phase === 'verifying'" @click="panel.close()">{{ phase === 'unknown' ? '稍后核实' : '取消' }}</button>
      <button v-if="phase === 'unknown' || phase === 'verifying'" type="button" class="vsa-btn vsa-btn--primary" :class="{ 'is-busy': phase === 'verifying' }" :disabled="phase === 'verifying'" @click="verify">
        <span v-if="phase === 'verifying'" class="vsa-spinner" aria-hidden="true" />重新核实
      </button>
      <button v-else type="button" class="vsa-btn vsa-btn--primary" :class="{ 'is-busy': phase === 'submitting' }" :disabled="!valid || phase === 'submitting'" @click="submit">
        <span v-if="phase === 'submitting'" class="vsa-spinner" aria-hidden="true" />{{ phase === 'submitting' ? '正在提交…' : confirmLabel }}
      </button>
    </PanelFooter>
  </form>
</template>

<style scoped>
.adjust {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.adjust__fields {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 16px;
  margin: 0;
  padding: 0;
  border: 0;
}

.adjust__fields > .vsa-field:last-child {
  grid-column: 1 / -1;
}

.adjust__fields input[type='radio'] {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.adjust__preview {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 20px;
  padding: 16px 20px;
  border-radius: var(--vsa-radius-card);
  background: var(--vsa-bg);
}

.adjust__side {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.adjust__label {
  color: var(--vsa-text-2);
  font-size: 13px;
}

.adjust__num {
  font-size: 32px;
  font-weight: 700;
  line-height: 1.1;
}

.adjust__num.is-danger {
  color: var(--vsa-danger);
}

.adjust__arrow {
  color: var(--vsa-text-2);
}

.adjust__version {
  margin-left: auto;
  color: var(--vsa-text-2);
  font-size: 13px;
}

.adjust__hint {
  margin: 0;
  color: var(--vsa-text-2);
  font-size: 13px;
}

@media (max-width: 767px) {
  .adjust__fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
