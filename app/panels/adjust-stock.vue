<script setup lang="ts">
import { computed, reactive, ref, useId } from 'vue'
import { PanelFooter, RequestError, usePanel } from '@lh199.123/vue-schema-admin/pages'
import { STOCK_CHECK, type AdjustmentReceipt, type AdjustmentRequest, type AdjustDirection, type Product } from '../../shared/contract.ts'
import { call, receiptOf, workspaceHeaders } from '../lib/api.ts'
import { operationHistory } from '../lib/pending.ts'
import StockBar from './stock-bar.vue'

/**
 * 调整库存面板（ui-design §8 第 6、8 条）。框架负责读取最新记录、焦点、关闭与失效查询；
 * 这里负责参数、预览、提交与核实：
 * - 先预览（12 → 9），确认按钮写明结果；提交中锁定表单，重复点击只受理一次；
 * - 版本冲突：展示最新库存与版本，保留已填的内容，由用户决定是否按最新数据重新确认；
 * - 结果未确认：不换新的操作标识重放。先按原操作标识核实；查到回执就按回执结束，
 *   查不到记录才允许用同一个操作标识重新提交（服务端按标识去重，原请求即使稍后到达也只记一次）。
 */
defineProps<{ resourceId: string; recordId: string | null }>()

const fieldId = useId()
const panel = usePanel<Product>()
const { forgetPending, markVerified, rememberPending } = operationHistory(panel.session.state.user?.id ?? '', panel.session.state.workspace?.id ?? '')

const form = reactive({ direction: 'decrease' as AdjustDirection, quantity: '', reason: '' })
const touched = ref(false)
const busy = ref(false)
const verifying = ref(false)
/** 被明确拒绝（参数、权限、库存不足等）：可以修改后重试。 */
const failure = ref<string | null>(null)
const conflict = ref<{ message: string } | null>(null)
const unknown = ref<{ operation: string; request: AdjustmentRequest; notFound: boolean } | null>(null)
const hint = ref<string | null>(null)

const stock = computed(() => panel.record.value?.stock ?? null)
const version = computed(() => panel.version.value)
const adjustmentsUrl = computed(() => `v1/products/${encodeURIComponent(panel.recordId ?? '')}/adjustments`)
const workspace = computed(() => panel.session.state.workspace?.id ?? null)
const quantity = computed(() => Number(form.quantity))
const validQuantity = computed(() => form.quantity !== '' && Number.isInteger(quantity.value) && quantity.value >= 1 && quantity.value <= 100_000)
const preview = computed(() => (stock.value === null || !validQuantity.value ? null : stock.value + (form.direction === 'decrease' ? -quantity.value : quantity.value)))

const quantityError = computed(() => {
  if (!validQuantity.value) return form.quantity === '' && !touched.value ? null : '请填写 1 至 100000 的整数'
  return preview.value !== null && preview.value < 0 ? `库存只有 ${String(stock.value)} 件，不能减少 ${String(quantity.value)} 件` : null
})
const reasonError = computed(() => (touched.value && form.reason.trim() === '' ? '请填写调整原因' : null))
const canSubmit = computed(
  () => quantityError.value === null && reasonError.value === null && preview.value !== null && version.value !== null && !busy.value && conflict.value === null && unknown.value === null,
)
const intent = computed(() => `${form.direction === 'decrease' ? '减少' : '增加'} ${String(quantity.value)} 件`)
const confirmLabel = computed(() => (validQuantity.value ? `确认${intent.value}` : '确认调整'))

/**
 * 写入没有得到确定结论：网络层失败（超时、断网），或网关与代理在上游断开时返回的 5xx。
 * 后一种情况客户端分不清它是不是真正的服务端错误，所以一律先核实。
 */
function isUnconfirmed(error: unknown): error is RequestError {
  if (!(error instanceof RequestError)) return false
  return error.kind === 'protocol' || error.kind === 'unknown-result' || error.kind === 'timeout' || error.kind === 'network' || error.kind === 'server' || error.kind === 'unknown'
}

function send(operation: string, request: AdjustmentRequest): Promise<AdjustmentReceipt> {
  return call(panel.request, { method: 'POST', url: adjustmentsUrl.value, body: request, headers: workspaceHeaders(workspace.value), operation }, receiptOf)
}

async function submit(): Promise<void> {
  touched.value = true
  if (!canSubmit.value) return
  const stockNow = stock.value
  const versionNow = version.value
  if (stockNow === null || versionNow === null) return
  const request: AdjustmentRequest = { version: Number(versionNow), direction: form.direction, quantity: quantity.value, reason: form.reason.trim() }
  const ctx = panel.writeContext()
  busy.value = true
  panel.setBusy(true)
  failure.value = null
  try {
    const receipt = await send(ctx.operation, request)
    settle(receipt, `库存已调整为 ${String(receipt.result.after)} 件（版本 ${String(receipt.result.version)}）`)
  } catch (error) {
    if (isUnconfirmed(error)) {
      rememberPending({ operation: ctx.operation, workspace: ctx.workspace ?? '', productId: panel.recordId ?? '', request, at: new Date().toISOString() })
      unknown.value = { operation: ctx.operation, request, notFound: false }
    } else if (error instanceof RequestError && error.kind === 'conflict') {
      // 服务端的冲突文案里已经写明最新版本与库存。
      conflict.value = { message: error.message }
    } else {
      failure.value = error instanceof RequestError ? error.message : '操作失败，请重试'
    }
  } finally {
    busy.value = false
    panel.setBusy(false)
  }
}

/** 冲突之后：让框架重新读取最新记录，已填的方向、数量与原因保持不变。 */
async function rebase(): Promise<void> {
  conflict.value = null
  await panel.invalidate()
}

/** 按原操作标识核实。查到了就按回执结束；查不到就说明可以安全地用同一个标识重新提交。 */
async function verify(): Promise<void> {
  const pending = unknown.value
  if (pending === null || verifying.value) return
  verifying.value = true
  hint.value = null
  try {
    const receipt = await call(panel.request, { url: `v1/operations/${encodeURIComponent(pending.operation)}`, headers: workspaceHeaders(workspace.value) }, receiptOf)
    settle(receipt, `已核实：库存 ${String(receipt.result.before)} → ${String(receipt.result.after)} 件（版本 ${String(receipt.result.version)}）`)
  } catch (error) {
    if (error instanceof RequestError && error.kind === 'not-found') {
      unknown.value = { ...pending, notFound: true }
      hint.value = '服务端没有这次操作的记录，原请求可能仍在处理。可以用同一个操作标识重新提交：即使原请求稍后才到达，服务端也只记一次。'
    } else {
      hint.value = error instanceof RequestError ? `没能核实：${error.message}` : '没能核实，请稍后再试'
    }
  } finally {
    verifying.value = false
  }
}

/** 只在核实确认「没有记录」之后出现：沿用原操作标识与原内容，服务端按键去重。 */
async function resubmit(): Promise<void> {
  const pending = unknown.value
  if (!pending?.notFound || busy.value || verifying.value) return
  busy.value = true
  panel.setBusy(true)
  hint.value = null
  try {
    const receipt = await send(pending.operation, pending.request)
    settle(receipt, `库存已调整为 ${String(receipt.result.after)} 件（版本 ${String(receipt.result.version)}）`)
  } catch (error) {
    if (error instanceof RequestError && error.kind === 'conflict') {
      // 原提交确实没有生效，而记录已被别人改了：回到冲突流程，按最新库存重新决定。
      forgetPending(pending.operation)
      unknown.value = null
      conflict.value = { message: error.message }
    } else if (isUnconfirmed(error)) {
      unknown.value = { ...pending, notFound: false }
      hint.value = '重新提交仍没有得到确认，请稍后再核实。'
    } else {
      hint.value = error instanceof RequestError ? error.message : '操作失败，请重试'
    }
  } finally {
    busy.value = false
    panel.setBusy(false)
  }
}

/** 一次操作有了确定结论：清掉待核实记录，标成已核实，让框架关闭对话框、失效查询并提示操作标识。 */
function settle(receipt: AdjustmentReceipt, message: string): void {
  forgetPending(receipt.operation)
  markVerified(receipt.operation)
  panel.done({ message, operation: receipt.operation })
}
</script>

<template>
  <form class="adjust" novalidate :aria-busy="busy" @submit.prevent="submit">
    <p class="adjust__now">
      <span>当前库存</span>
      <strong class="vsa-num adjust__stock" :class="{ 'is-low': stock !== null && stock > 0 && stock < STOCK_CHECK.threshold }">{{ stock ?? '…' }}</strong>
      <span>件</span>
      <span v-if="version !== null" class="adjust__meta vsa-num">版本 {{ version }}</span>
    </p>
    <StockBar v-if="stock !== null" :value="stock" class="adjust__bar" />

    <template v-if="unknown">
      <div class="vsa-notice vsa-notice--warning adjust__notice" role="alert">
        <span>结果尚未确认：{{ unknown.request.direction === 'decrease' ? '减少' : '增加' }} {{ unknown.request.quantity }} 件已提交，但没有收到服务端的确认。核实之前不会换一个新的操作重复提交。</span>
        <span class="vsa-notice__id vsa-num">{{ unknown.operation }}</span>
      </div>
      <p v-if="hint" class="adjust__hint" role="status">{{ hint }}</p>
    </template>

    <template v-else>
      <div v-if="failure" class="vsa-notice vsa-notice--danger adjust__notice" role="alert">{{ failure }}</div>
      <div v-if="conflict" class="vsa-notice vsa-notice--warning adjust__notice" role="alert">
        <span>{{ conflict.message }}你填写的「{{ intent }}」已保留，核对后可以按最新库存重新预览。</span>
      </div>

      <fieldset class="adjust__field" :disabled="busy">
        <legend class="vsa-field__label">方向</legend>
        <div class="vsa-segment" role="radiogroup" aria-label="调整方向">
          <label class="vsa-choice" :class="{ 'is-on': form.direction === 'decrease' }"><input v-model="form.direction" type="radio" :name="`${fieldId}-direction`" value="decrease" />减少</label>
          <label class="vsa-choice" :class="{ 'is-on': form.direction === 'increase' }"><input v-model="form.direction" type="radio" :name="`${fieldId}-direction`" value="increase" />增加</label>
        </div>
      </fieldset>

      <label class="vsa-field adjust__field">
        <span class="vsa-field__label">数量<span class="vsa-field__required" aria-hidden="true">*</span></span>
        <input v-model="form.quantity" class="vsa-input vsa-num" type="number" inputmode="numeric" min="1" step="1" placeholder="例如 3" :disabled="busy" :aria-invalid="quantityError !== null" aria-required="true" :aria-describedby="quantityError ? `${fieldId}-quantity-error` : undefined" />
        <span v-if="quantityError" :id="`${fieldId}-quantity-error`" class="vsa-field__error">{{ quantityError }}</span>
      </label>

      <label class="vsa-field adjust__field">
        <span class="vsa-field__label">原因<span class="vsa-field__required" aria-hidden="true">*</span></span>
        <input v-model="form.reason" class="vsa-input" type="text" maxlength="200" placeholder="例如：临期促销、盘点差异" :disabled="busy" :aria-invalid="reasonError !== null" aria-required="true" :aria-describedby="reasonError ? `${fieldId}-reason-error` : undefined" />
        <span v-if="reasonError" :id="`${fieldId}-reason-error`" class="vsa-field__error">{{ reasonError }}</span>
      </label>

      <div class="adjust__preview" aria-live="polite">
        <span class="adjust__preview-label">调整后预览</span>
        <template v-if="preview !== null">
          <StockBar :value="preview" class="adjust__bar" />
          <p class="adjust__preview-text" role="status">
            <span class="vsa-num">{{ stock }}</span> → <strong class="vsa-num">{{ preview }}</strong> 件
            <template v-if="preview === 0">，缺货</template>
            <template v-else-if="preview > 0 && preview < STOCK_CHECK.threshold">，低于门槛 {{ STOCK_CHECK.threshold }}</template>
          </p>
        </template>
        <p v-else class="adjust__preview-text adjust__preview-text--empty">填写数量后显示调整后的库存。</p>
      </div>

      <button type="submit" class="vsa-visually-hidden" :disabled="!canSubmit" tabindex="-1" aria-hidden="true">确认调整</button>
    </template>

    <PanelFooter>
      <template v-if="unknown">
        <button type="button" class="vsa-btn vsa-btn--quiet" @click="panel.close()">稍后处理</button>
        <button type="button" class="vsa-btn vsa-btn--outline" :disabled="verifying || busy" @click="verify">{{ verifying ? '核实中…' : '重新核实' }}</button>
        <button v-if="unknown.notFound" type="button" class="vsa-btn vsa-btn--primary" :disabled="busy || verifying" @click="resubmit">{{ busy ? '提交中…' : '用同一操作标识重新提交' }}</button>
      </template>
      <template v-else>
        <button type="button" class="vsa-btn vsa-btn--quiet" @click="panel.close()">取消</button>
        <button v-if="conflict" type="button" class="vsa-btn vsa-btn--primary" @click="rebase">按最新库存重新预览</button>
        <button v-else type="button" class="vsa-btn vsa-btn--primary" :disabled="!canSubmit" @click="submit">{{ busy ? '提交中…' : confirmLabel }}</button>
      </template>
    </PanelFooter>
  </form>
</template>

<style scoped>
.adjust {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.adjust__now {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0;
  color: var(--vsa-text-2);
  font-size: 13px;
}

.adjust__stock {
  color: var(--vsa-text);
  font-size: 22px;
  font-weight: 700;
}

.adjust__stock.is-low {
  color: var(--vsa-warning);
}

.adjust__meta {
  margin-left: auto;
  font-size: 12px;
}

.adjust__bar {
  margin-top: -8px;
}

.adjust__field {
  margin: 0;
  padding: 0;
  border: 0;
}

.adjust__field legend {
  padding: 0;
  margin-bottom: 6px;
}

.adjust__notice {
  align-items: flex-start;
}

.adjust__hint {
  margin: 0;
  color: var(--vsa-text-2);
  font-size: 13px;
}

.adjust__preview {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px;
  border-radius: var(--vsa-radius-input);
  background: var(--vsa-sunken);
}

.adjust__preview-label {
  color: var(--vsa-text-2);
  font-size: 12px;
}

.adjust__preview-text {
  margin: 0;
  color: var(--vsa-text);
  font-size: 15px;
}

.adjust__preview-text strong {
  font-size: 22px;
}

.adjust__preview-text--empty {
  color: var(--vsa-text-2);
  font-size: 13px;
}
</style>
