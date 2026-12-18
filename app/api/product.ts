import type { DataProvider, ListQuery, ProviderContext, RequestOptions, UpdateContext, WriteContext } from '@lh199.123/vue-schema-admin/pages'
import { VIEW, type Product, type ProductStatus } from '../../shared/contract.ts'
import { call, createdOf, listOf, productOf, workspaceHeaders } from '../lib/api.ts'

/**
 * 商品接口映射（technical-design §10）：把框架的查询契约翻译成 Demo 接口服务的 HTTP 请求，再把返回翻译回契约。
 * 每个请求都带当前工作区；取消、超时、错误分类与操作标识由框架的请求客户端负责。
 * 真实项目在这里对接自己的后端，数据范围、权限与版本由服务端落实。
 */

type Query = NonNullable<RequestOptions['query']>

const productUrl = (id: string): string => `v1/products/${encodeURIComponent(id)}`

/** 「且」条件的值：区间为 { from, to }，缺的一端为 null。 */
function range(value: unknown): { from: number | null; to: number | null } | null {
  if (typeof value !== 'object' || value === null) return null
  const { from, to } = value as { from?: unknown; to?: unknown }
  return { from: typeof from === 'number' ? from : null, to: typeof to === 'number' ? to : null }
}

/** 框架的列表查询 → 接口的查询参数。视图的默认条件（库存巡检：启用且低库存）由服务端按 view 加上。 */
function listQuery(query: ListQuery): Query {
  const params: Record<string, string | number> = { page: query.page, pageSize: query.pageSize, view: query.view ?? VIEW.maintenance }
  if (query.sort.length > 0) params['sort'] = query.sort.map((rule) => `${rule.field}.${rule.dir}`).join(',')
  for (const condition of query.filters) {
    if (condition.field === 'name' && condition.op === 'contains' && typeof condition.value === 'string') {
      params['name'] = condition.value
    } else if (condition.field === 'status' && condition.op === 'in' && Array.isArray(condition.value)) {
      params['status'] = condition.value.map(String).join(',')
    } else if ((condition.field === 'price' || condition.field === 'stock') && condition.op === 'between') {
      const bounds = range(condition.value)
      const side = condition.field === 'price' ? 'Price' : 'Stock'
      if (bounds !== null) {
        if (bounds.from !== null) params[`min${side}`] = bounds.from
        if (bounds.to !== null) params[`max${side}`] = bounds.to
      }
    }
  }
  return params
}

async function readProduct(id: string, ctx: ProviderContext): Promise<Product> {
  return call(ctx.request, { url: productUrl(id), headers: workspaceHeaders(ctx.workspace), signal: ctx.signal }, productOf)
}

async function setStatus(id: string, status: ProductStatus, ctx: WriteContext): Promise<Product> {
  const { version } = await readProduct(id, ctx)
  return call(ctx.request, { method: 'POST', url: `${productUrl(id)}/status`, body: { status, version }, headers: workspaceHeaders(ctx.workspace), operation: ctx.operation }, productOf)
}

export default {
  async list(query: ListQuery, ctx: ProviderContext) {
    return call(ctx.request, { url: 'v1/products', query: listQuery(query), headers: workspaceHeaders(ctx.workspace), signal: ctx.signal }, listOf)
  },

  /** 框架用 version 做编辑与调整库存的乐观并发：打开时读到的版本随写入带回服务端。 */
  async getOne(id: string, ctx: ProviderContext) {
    const record = await readProduct(id, ctx)
    return { record, version: String(record.version) }
  },

  async create(values: Readonly<Record<string, unknown>>, ctx: WriteContext) {
    await call(ctx.request, { method: 'POST', url: 'v1/products', body: values, headers: workspaceHeaders(ctx.workspace), operation: ctx.operation }, createdOf)
  },

  /** patch 只含改过的字段；没有读到版本时不能保存，避免覆盖别人的修改。 */
  async update(id: string, patch: Readonly<Record<string, unknown>>, ctx: UpdateContext) {
    const version = Number(ctx.version)
    if (ctx.version === null || !Number.isInteger(version)) throw new Error('没有读到这条记录的版本，请关闭后重新打开再保存')
    await call(ctx.request, { method: 'PATCH', url: productUrl(id), body: { ...patch, version }, headers: workspaceHeaders(ctx.workspace), operation: ctx.operation }, productOf)
  },

  /** 删除只针对草稿；带上读到的版本，记录被改过时服务端返回冲突。 */
  async remove(id: string, ctx: WriteContext) {
    const { version } = await readProduct(id, ctx)
    await call(ctx.request, { method: 'DELETE', url: productUrl(id), query: { version }, headers: workspaceHeaders(ctx.workspace), operation: ctx.operation }, (body) => (body === undefined ? {} : null))
  },

  actions: {
    async activate(id: string, ctx: WriteContext) {
      return setStatus(id, 'active', ctx)
    },
    async deactivate(id: string, ctx: WriteContext) {
      return setStatus(id, 'inactive', ctx)
    },
  },
} satisfies DataProvider<Product>
