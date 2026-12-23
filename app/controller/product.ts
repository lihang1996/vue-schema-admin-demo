import { Controller, type RequestContext } from '@lh199.123/vue-schema-admin/server'
import { OPERATION_HEADER, type AdjustDirection, type ProductStatus } from '../../shared/contract.ts'
import { authOf } from '../../server/identity.ts'
import { integer, parseSort, parseStatuses, parseView, text } from '../../server/queries.ts'
import type { PatchInput } from '../service/product.ts'

/** 商品接口。控制器只做请求转换，业务规则在 ProductService。 */
export default class ProductController extends Controller {
  list(ctx: RequestContext) {
    const query = ctx.query
    return this.service.product.list(authOf(ctx), {
      page: integer(query, 'page') ?? 1,
      pageSize: integer(query, 'pageSize') ?? 20,
      sort: parseSort(query),
      view: parseView(query),
      name: text(query, 'name'),
      status: parseStatuses(query),
      minPrice: integer(query, 'minPrice'),
      maxPrice: integer(query, 'maxPrice'),
      minStock: integer(query, 'minStock'),
      maxStock: integer(query, 'maxStock'),
    })
  }

  /** 记录里带 version；数据提供器把它转成框架需要的 { record, version }。 */
  getOne(ctx: RequestContext) {
    return this.service.product.getOne(authOf(ctx), param(ctx, 'id'))
  }

  create(ctx: RequestContext<{ readonly name: string; readonly category?: string | null; readonly price: number; readonly stock?: number }>) {
    ctx.status(201)
    return this.service.product.create(authOf(ctx), {
      name: ctx.body.name,
      category: ctx.body.category ?? null,
      price: ctx.body.price,
      stock: ctx.body.stock ?? null,
    })
  }

  /** 只提交改过的字段：没有出现在请求体里的字段不会出现在 patch 里。 */
  async update(
    ctx: RequestContext<{ readonly version: number; readonly name?: string; readonly category?: string | null; readonly price?: number }>,
  ) {
    const { version, name, category, price } = ctx.body
    const patch: PatchInput = { version, ...(name !== undefined ? { name } : {}), ...(category !== undefined ? { category } : {}), ...(price !== undefined ? { price } : {}) }
    return this.service.product.update(authOf(ctx), param(ctx, 'id'), patch)
  }

  async remove(ctx: RequestContext) {
    await this.service.product.remove(authOf(ctx), param(ctx, 'id'), integer(ctx.query, 'version'))
  }

  async status(ctx: RequestContext<{ readonly status: ProductStatus; readonly version?: number }>) {
    return this.service.product.setStatus(authOf(ctx), param(ctx, 'id'), ctx.body.status, ctx.body.version ?? null)
  }

  /** 回执字段平铺返回（与查回执接口同一个形状），另带 replayed：首次成功 201，同一操作标识的重放 200。 */
  async adjust(ctx: RequestContext<{ readonly version: number; readonly direction: AdjustDirection; readonly quantity: number; readonly reason: string }>) {
    const auth = authOf(ctx)
    const operation = text(ctx.headers, OPERATION_HEADER)
    if (operation === null) throw new Error(`调整库存缺少 ${OPERATION_HEADER} 请求头`)
    const { version, direction, quantity, reason } = ctx.body
    const result = await this.service.product.adjust(auth, param(ctx, 'id'), { version, direction, quantity, reason }, { operation, requestId: ctx.requestId })
    ctx.status(result.replayed ? 200 : 201)
    return { ...result.receipt, replayed: result.replayed }
  }

  ledger(ctx: RequestContext) {
    return { rows: this.service.product.ledger(authOf(ctx), param(ctx, 'id')) }
  }

  alerts(ctx: RequestContext) {
    const threshold = integer(ctx.query, 'threshold')
    if (threshold === null) throw new Error('低库存计数缺少 threshold')
    return this.service.product.alerts(authOf(ctx), threshold)
  }
}

function param(ctx: RequestContext, key: string): string {
  const value = ctx.params[key]
  if (value === undefined) throw new Error(`请求缺少路径参数 ${key}`)
  return value
}
