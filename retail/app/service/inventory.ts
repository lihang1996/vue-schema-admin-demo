import { HttpError, Service } from '@lh199.123/vue-schema-admin/server'
import { storeOf, type Actor } from '../../lib/context.ts'
import type { LedgerEntry, Receipt } from '../../lib/types.ts'

export interface AdjustInput {
  delta: number
  reason: string
  version: string
}

/** 演示用故障：提交落库后不回响应，模拟「写入成功但网络断开」。只在 demoTools 打开时可设置。 */
export const faults = { dropNextAdjustment: false }

export default class InventoryService extends Service {
  private get store() {
    return storeOf(this.app)
  }

  /**
   * 调整库存。一次调整由操作标识（x-operation-id）唯一确定：
   * - 同一标识、同一内容：返回第一次的回执，不再扣减（并发重放在写入队列里串行，也只有一条流水）；
   * - 同一标识、不同内容：422，要求重新发起；
   * - 版本与当前不一致：409，带回最新库存与版本，由界面让用户按新值重新确认。
   */
  async adjust(actor: Actor, productId: string, operation: string, input: AdjustInput): Promise<{ receipt: Receipt; replay: boolean }> {
    const fingerprint = JSON.stringify([actor.workspace, productId, input.delta, input.reason, input.version, actor.user.id])
    return this.store.write((draft) => {
      const existing = draft.operations[operation]
      if (existing) {
        if (existing.fingerprint !== fingerprint) throw new HttpError(422, 'RETAIL_OPERATION_REUSED', '这个操作标识已用于另一次调整，请重新发起')
        return { receipt: existing.receipt, replay: true }
      }
      const product = draft.products[actor.workspace]?.[productId]
      if (!product) throw new HttpError(404, 'RETAIL_PRODUCT_NOT_FOUND', `商品 ${productId} 不存在或不属于当前工作区`)
      if (String(product.version) !== input.version) {
        throw new HttpError(409, 'VSA_E_CONFLICT', `库存已被他人调整：当前 ${String(product.stock)} 件，版本 ${String(product.version)}`, {
          latest: { stock: product.stock, version: String(product.version) },
        })
      }
      const after = product.stock + input.delta
      if (after < 0) throw new HttpError(422, 'RETAIL_STOCK_SHORT', '库存不足', { fields: [{ path: 'delta', message: `当前只有 ${String(product.stock)} 件，最多减少 ${String(product.stock)} 件` }] })
      const at = new Date().toISOString()
      const entry: LedgerEntry = {
        id: `L-${String(draft.ledger.length + 1).padStart(4, '0')}`,
        workspace: actor.workspace,
        productId,
        operation,
        delta: input.delta,
        before: product.stock,
        after,
        version: product.version + 1,
        reason: input.reason,
        user: { id: actor.user.id, name: actor.user.name },
        at,
      }
      Object.assign(product, { stock: after, version: entry.version, updatedAt: at })
      draft.ledger.push(entry)
      const receipt: Receipt = { operation, workspace: actor.workspace, productId, delta: input.delta, before: entry.before, stock: after, version: String(entry.version), ledgerId: entry.id, at }
      draft.operations[operation] = { fingerprint, receipt }
      return { receipt, replay: false }
    })
  }

  /** 按操作标识查回执。只返回当前工作区的操作；查不到说明这次调整没有生效。 */
  receipt(actor: Actor, operation: string): Receipt {
    const found = this.store.data.operations[operation]?.receipt
    if (!found || found.workspace !== actor.workspace) throw new HttpError(404, 'RETAIL_OPERATION_UNKNOWN', '没有找到这次调整：它没有生效，可以重新发起')
    return found
  }

  ledger(actor: Actor, productId: string): { stock: number; threshold: number; entries: LedgerEntry[] } {
    const product = this.service.product.find(actor, productId)
    const entries = this.store.data.ledger.filter((e) => e.workspace === actor.workspace && e.productId === productId).reverse().slice(0, 50)
    return { stock: product.stock, threshold: this.threshold(actor), entries }
  }

  /** 低库存计数：只数启用商品，库存严格低于门槛。 */
  lowStock(actor: Actor): { threshold: number; count: number } {
    const threshold = this.threshold(actor)
    const count = Object.values(this.store.data.products[actor.workspace] ?? {}).filter((p) => p.status === 'active' && p.stock < threshold).length
    return { threshold, count }
  }

  async setThreshold(actor: Actor, threshold: number): Promise<{ threshold: number; count: number }> {
    await this.store.write((draft) => {
      const ws = draft.workspaces[actor.workspace]
      if (ws) ws.threshold = threshold
    })
    return this.lowStock(actor)
  }

  private threshold(actor: Actor): number {
    return this.store.data.workspaces[actor.workspace]?.threshold ?? 0
  }
}
