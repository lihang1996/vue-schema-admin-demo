import { HttpError, Service } from '@lh199.123/vue-schema-admin/server'
import { ABILITY, STOCK_CHECK, VIEW, type Ability, type AdjustmentReceipt, type AdjustmentRequest, type LedgerEntry, type Product, type ProductStatus, type StockAlerts } from '../../shared/contract.ts'
import type { DemoDatabase, Stored, WorkspaceData } from '../../server/seed.ts'
import type { AuthUser } from './auth.ts'

declare module '@lh199.123/vue-schema-admin/server' {
  interface ServiceMap {
    product: ProductService
  }
}

export interface SortRule {
  readonly field: string
  readonly dir: 'asc' | 'desc'
}

/** 列表查询。筛选值为 null 表示没有这个条件。 */
export interface ListQuery {
  readonly page: number
  readonly pageSize: number
  readonly sort: readonly SortRule[]
  /** 发起请求的视图；视图的默认条件在这里映射成服务端约束。 */
  readonly view: string
  readonly name: string | null
  readonly status: readonly ProductStatus[]
  readonly minPrice: number | null
  readonly maxPrice: number | null
  readonly minStock: number | null
  readonly maxStock: number | null
}

export interface CreateInput {
  readonly name: string
  readonly category: string | null
  readonly price: number
  readonly stock: number | null
}

/** 局部更新只带改过的字段。库存不在这里：它只能通过调整库存动作改变。 */
export interface PatchInput {
  readonly version: number
  readonly name?: string
  readonly category?: string | null
  readonly price?: number
}

export const SORTABLE_FIELDS: readonly string[] = ['id', 'name', 'price', 'stock', 'status', 'updatedAt']

const ERROR = {
  forbidden: 'DEMO_E_FORBIDDEN',
  notFound: 'DEMO_E_PRODUCT_NOT_FOUND',
  versionConflict: 'DEMO_E_VERSION_CONFLICT',
  operationMismatch: 'DEMO_E_OPERATION_MISMATCH',
  operationNotFound: 'DEMO_E_OPERATION_NOT_FOUND',
  nameConflict: 'DEMO_E_NAME_CONFLICT',
  notDraft: 'DEMO_E_NOT_DRAFT',
  sameStatus: 'DEMO_E_SAME_STATUS',
  stockNegative: 'DEMO_E_STOCK_NEGATIVE',
} as const

/**
 * 商品业务：列表、详情、增删改、启停、库存调整、回执与流水。
 * 所有写入都经过 store.transact：串行执行，先落盘再应答。库存只在这里的 adjust 里变化。
 */
export default class ProductService extends Service {
  list(auth: AuthUser, q: ListQuery): { readonly rows: readonly Product[]; readonly total: number } {
    const scope = this.scope(auth.workspace)
    const matched = scope.products.filter((p) => {
      // 视图的默认条件由服务端加上，客户端不管从哪个视图发起都绕不过去。
      if (q.view === VIEW.stockCheck && !(p.status === 'active' && p.stock < STOCK_CHECK.threshold)) return false
      if (q.name !== null && !p.name.includes(q.name)) return false
      if (q.status.length > 0 && !q.status.includes(p.status)) return false
      if (q.minPrice !== null && p.price < q.minPrice) return false
      if (q.maxPrice !== null && p.price > q.maxPrice) return false
      if (q.minStock !== null && p.stock < q.minStock) return false
      if (q.maxStock !== null && p.stock > q.maxStock) return false
      return true
    })
    const sorted = [...matched].sort((a, b) => {
      for (const rule of q.sort) {
        const order = compare(a, b, rule.field)
        if (order !== 0) return rule.dir === 'asc' ? order : -order
      }
      return compare(a, b, 'id')
    })
    const start = (q.page - 1) * q.pageSize
    return { rows: sorted.slice(start, start + q.pageSize), total: sorted.length }
  }

  getOne(auth: AuthUser, productId: string): Product {
    return this.find(this.scope(auth.workspace), productId)
  }

  async create(auth: AuthUser, input: CreateInput): Promise<{ readonly id: string; readonly record: Product }> {
    this.require(auth, ABILITY.create, '新建商品')
    this.require(auth, ABILITY.priceWrite, '设置售价', 'price')
    const name = input.name.trim()
    if (name === '') throw new HttpError(400, 'DEMO_E_NAME_REQUIRED', '商品名称不能为空', { fields: [{ path: 'name', message: '必填' }] })
    return this.app.store.transact((db) => {
      const scope = scopeOf(db, auth.workspace)
      if (scope.products.some((p) => p.name === name)) throw new HttpError(409, ERROR.nameConflict, `已经有名为「${name}」的商品`)
      const last = scope.lastProductNumber ?? scope.products.reduce((max, p) => Math.max(max, Number(p.id.slice(2))), 1000)
      const next = last + 1
      scope.lastProductNumber = next
      const id = `P-${String(next)}`
      const now = new Date().toISOString()
      const record: Product = {
        id,
        name,
        category: input.category,
        price: input.price,
        stock: input.stock ?? 0,
        status: 'draft',
        version: 1,
        createdAt: now,
        updatedAt: now,
        stockUpdatedAt: null,
      }
      scope.products.push(record)
      return { id, record }
    })
  }

  async update(auth: AuthUser, productId: string, patch: PatchInput): Promise<Product> {
    this.require(auth, ABILITY.edit, '修改商品')
    if (patch.price !== undefined) this.require(auth, ABILITY.priceWrite, '修改售价', 'price')
    return this.app.store.transact((db) => {
      const product = this.find(scopeOf(db, auth.workspace), productId)
      if (product.version !== patch.version) throw versionConflict(product)
      const now = new Date().toISOString()
      if (patch.name !== undefined) {
        const name = patch.name.trim()
        if (name === '') throw new HttpError(400, 'DEMO_E_NAME_REQUIRED', '商品名称不能为空', { fields: [{ path: 'name', message: '必填' }] })
        if (scopeOf(db, auth.workspace).products.some((p) => p.id !== productId && p.name === name)) throw new HttpError(409, ERROR.nameConflict, `已经有名为「${name}」的商品`)
        product.name = name
      }
      if (patch.category !== undefined) product.category = patch.category
      if (patch.price !== undefined) product.price = patch.price
      product.version += 1
      product.updatedAt = now
      return product
    })
  }

  /** 只能删除草稿；带了版本时版本必须一致。等事务落盘后才返回，调用方拿到响应时删除已经生效。 */
  async remove(auth: AuthUser, productId: string, version: number | null): Promise<void> {
    this.require(auth, ABILITY.remove, '删除商品')
    await this.app.store.transact((db) => {
      const scope = scopeOf(db, auth.workspace)
      const product = this.find(scope, productId)
      if (version !== null && product.version !== version) throw versionConflict(product)
      if (product.status !== 'draft') throw new HttpError(409, ERROR.notDraft, `「${product.name}」不是草稿，不能删除`, { latest: product })
      if (scope.ledger.some((row) => row.productId === productId)) {
        throw new HttpError(409, 'DEMO_E_HAS_LEDGER', '商品已有库存流水，不能删除')
      }
      scope.products.splice(scope.products.indexOf(product), 1)
    })
  }

  /** 启用或停用。状态只能通过这里改变，编辑表单里不出现。 */
  async setStatus(auth: AuthUser, productId: string, status: ProductStatus, version: number | null): Promise<Product> {
    this.require(auth, ABILITY.edit, '启用或停用商品')
    return this.app.store.transact((db) => {
      const product = this.find(scopeOf(db, auth.workspace), productId)
      if (version !== null && product.version !== version) throw versionConflict(product)
      if (product.status === status) throw new HttpError(422, ERROR.sameStatus, `「${product.name}」已经是${statusLabel(status)}状态`, { latest: product })
      if (status === 'active' && product.price <= 0) throw new HttpError(422, 'DEMO_E_PRICE_REQUIRED', '售价大于 0 的商品才能启用')
      product.status = status
      product.version += 1
      product.updatedAt = new Date().toISOString()
      return product
    })
  }

  /**
   * 调整库存。同一个操作标识只生效一次：
   * - 相同标识、相同内容（商品、版本、方向、数量、原因）再次到达时，返回第一次的回执，不再扣减；
   * - 相同标识、不同内容被拒绝；版本不是最新时返回 409 并带上最新记录。
   */
  adjust(
    auth: AuthUser,
    productId: string,
    request: AdjustmentRequest,
    meta: { readonly operation: string; readonly requestId: string },
  ): Promise<{ readonly receipt: AdjustmentReceipt; readonly replayed: boolean }> {
    this.require(auth, ABILITY.adjustStock, '调整库存')
    return this.app.store.transact((db) => {
      const scope = scopeOf(db, auth.workspace)
      if (!request.reason.trim()) throw new HttpError(400, 'DEMO_E_REASON_REQUIRED', '调整原因不能为空')
      const prior = Object.hasOwn(scope.operations, meta.operation) ? scope.operations[meta.operation] : undefined
      if (prior) {
        if (prior.productId === productId && sameRequest(prior.request, request)) return { receipt: prior, replayed: true }
        throw new HttpError(409, ERROR.operationMismatch, '这个操作标识已经用于另一次不同的调整，请重新发起', { latest: prior })
      }
      const product = this.find(scope, productId)
      if (product.version !== request.version) throw versionConflict(product)
      const before = product.stock
      const after = before + (request.direction === 'decrease' ? -request.quantity : request.quantity)
      if (!Number.isSafeInteger(after)) throw new HttpError(422, 'DEMO_E_STOCK_LIMIT', '库存超出可用范围')
      if (after < 0) throw new HttpError(422, ERROR.stockNegative, `库存不足：当前 ${String(before)} 件，不能减少 ${String(request.quantity)} 件`, { latest: product })
      const at = new Date().toISOString()
      product.stock = after
      product.version += 1
      product.updatedAt = at
      product.stockUpdatedAt = at
      scope.seq += 1
      const receipt: AdjustmentReceipt = {
        operation: meta.operation,
        kind: 'adjustment',
        productId,
        request,
        result: { before, after, version: product.version },
        by: { id: auth.user.id, name: auth.user.name },
        at,
        requestId: meta.requestId,
      }
      // 操作标识来自请求头，用户可控：用 defineProperty 写入，`__proto__` 这类键也只会落成普通自有属性，
      // 不会被 Object.prototype 的继承属性吃掉（普通赋值 scope.operations['__proto__'] = … 会静默失败）。
      Object.defineProperty(scope.operations, meta.operation, { value: receipt, enumerable: true, writable: true, configurable: true })
      scope.ledger.push({
        id: `L-${String(scope.seq).padStart(4, '0')}`,
        productId,
        operation: meta.operation,
        direction: request.direction,
        quantity: request.quantity,
        before,
        after,
        version: product.version,
        reason: request.reason,
        by: auth.user.name,
        at,
      })
      return { receipt, replayed: false }
    })
  }

  /** 按操作标识查回执。回执属于创建它的工作区，在别的工作区查不到。 */
  receipt(auth: AuthUser, operation: string): AdjustmentReceipt {
    const operations = this.scope(auth.workspace).operations
    const found = Object.hasOwn(operations, operation) ? operations[operation] : undefined
    if (!found) throw new HttpError(404, ERROR.operationNotFound, `没有操作 ${operation} 的记录`)
    return found
  }

  /** 某个商品的库存流水，最新的在前。 */
  ledger(auth: AuthUser, productId: string): readonly LedgerEntry[] {
    const scope = this.scope(auth.workspace)
    this.find(scope, productId)
    return scope.ledger.filter((entry) => entry.productId === productId).reverse()
  }

  /** 低库存计数：只数启用的商品，与请求来自哪个视图无关。 */
  alerts(auth: AuthUser, threshold: number): StockAlerts {
    const ids = this.scope(auth.workspace)
      .products.filter((p) => p.status === 'active' && p.stock < threshold)
      .map((p) => p.id)
    return { workspace: auth.workspace, threshold, count: ids.length, ids }
  }

  private scope(workspace: string): WorkspaceData {
    return scopeOf(this.app.store.read(), workspace)
  }

  /** 事务里用的查找：返回存储中的可变记录，修改后再由 transact 落盘。 */
  private find(scope: WorkspaceData, productId: string): Stored<Product> {
    const found = scope.products.find((p) => p.id === productId)
    if (!found) throw new HttpError(404, ERROR.notFound, `商品 ${productId} 不存在或不属于当前工作区`)
    return found
  }

  /** 能力不足时拒绝；field 用于把拒绝定位到具体字段（例如售价）。 */
  private require(auth: AuthUser, ability: Ability, label: string, field?: string): void {
    if (auth.abilities.includes(ability)) return
    const message = `没有${label}的权限（需要能力 ${ability}）`
    throw new HttpError(403, ERROR.forbidden, message, field ? { fields: [{ path: field, message }] } : {})
  }
}

function scopeOf(db: DemoDatabase, workspace: string): WorkspaceData {
  const scope = db.workspaces[workspace]
  if (!scope) throw new Error(`演示数据里没有工作区「${workspace}」：运行 npm run data:reset 重新生成`)
  return scope
}

function sameRequest(a: AdjustmentRequest, b: AdjustmentRequest): boolean {
  return a.version === b.version && a.direction === b.direction && a.quantity === b.quantity && a.reason === b.reason
}

function versionConflict(product: Product): HttpError {
  return new HttpError(409, ERROR.versionConflict, `「${product.name}」已被他人修改：现在是版本 ${String(product.version)}、库存 ${String(product.stock)}。请核对后再决定`, { latest: product })
}

function statusLabel(status: ProductStatus): string {
  return status === 'active' ? '启用' : status === 'inactive' ? '停用' : '草稿'
}

function compare(a: Product, b: Product, field: string): number {
  const x = a[field as keyof Product]
  const y = b[field as keyof Product]
  if (typeof x === 'number' && typeof y === 'number') return x - y
  return String(x ?? '').localeCompare(String(y ?? ''), 'zh-Hans-CN')
}
