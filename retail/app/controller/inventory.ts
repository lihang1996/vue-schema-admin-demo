import { Controller, HttpError, type RequestContext } from '@lh199.123/vue-schema-admin/server'
import { need } from '../../lib/context.ts'
import { faults, type AdjustInput } from '../service/inventory.ts'

const OPERATION = /^[A-Za-z0-9_-]{8,80}$/

/** 等到客户端放弃（断开）或超时：用于「已落库但响应丢失」的演示故障。 */
function untilAbandoned(signal: AbortSignal, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true })
  })
}

export default class InventoryController extends Controller {
  async adjust(ctx: RequestContext<AdjustInput>) {
    const actor = need(ctx, 'product.adjustStock', '当前账号没有调整库存的权限')
    const operation = ctx.headers['x-operation-id']
    if (typeof operation !== 'string' || !OPERATION.test(operation)) {
      throw new HttpError(400, 'RETAIL_OPERATION_REQUIRED', '缺少操作标识：请求头 x-operation-id 应为 8–80 位字母、数字、下划线或连字符')
    }
    const { receipt, replay } = await this.service.inventory.adjust(actor, (ctx.params as { id: string }).id, operation, ctx.body)
    if (!replay && faults.dropNextAdjustment) {
      faults.dropNextAdjustment = false
      await untilAbandoned(ctx.signal, 60_000)
    }
    ctx.status(replay ? 200 : 201)
    return { ...receipt, replay }
  }

  receipt(ctx: RequestContext) {
    return this.service.inventory.receipt(need(ctx, 'product.view'), (ctx.params as { operation: string }).operation)
  }

  ledger(ctx: RequestContext) {
    return this.service.inventory.ledger(need(ctx, 'product.view'), (ctx.params as { id: string }).id)
  }

  lowStock(ctx: RequestContext) {
    return this.service.inventory.lowStock(need(ctx, 'product.view'))
  }

  setThreshold(ctx: RequestContext<{ threshold: number }>) {
    return this.service.inventory.setThreshold(need(ctx, 'inventory.settings', '当前账号不能修改低库存门槛'), ctx.body.threshold)
  }
}
