import type { DataProvider, ListQuery } from '@lh199.123/vue-schema-admin/pages'

export interface Product {
  id: string
  name: string
  category: string | null
  /** 分。 */
  price: number
  stock: number
  status: 'active' | 'inactive' | 'draft'
  updatedAt: string
}

const at = (id: string) => `products/${encodeURIComponent(id)}`

/** 把统一的筛选、排序、视图映射成接口参数。库存巡检的默认条件由服务端按 view 落实。 */
function listParams(query: ListQuery) {
  const params: Record<string, string | number | string[] | null> = { view: query.view ?? 'main', page: query.page, pageSize: query.pageSize }
  for (const c of query.filters) {
    if (c.field === 'name' && c.op === 'contains') params['name'] = String(c.value)
    if (c.field === 'status' && c.op === 'in') params['status'] = c.value as string[]
    if (c.field === 'price' && c.op === 'between') {
      const { from, to } = c.value as { from: number | null; to: number | null }
      params['priceFrom'] = from
      params['priceTo'] = to
    }
  }
  params['sort'] = query.sort.map((s) => `${s.field}:${s.dir}`)
  return params
}

export default {
  list: (query, { request, signal }) => request({ url: 'products', query: listParams(query), signal }),
  getOne: (id, { request, signal }) => request({ url: at(id), signal }),
  create: (values, { request, operation }) => request({ method: 'POST', url: 'products', body: values, operation }),
  update: (id, patch, { request, operation, version }) => request({ method: 'PATCH', url: at(id), body: { version, patch }, operation }),
  async remove(id, { request, operation }) {
    await request({ method: 'DELETE', url: at(id), operation })
  },
  actions: {
    activate: (id, { request, operation }) => request({ method: 'POST', url: `${at(id)}/status`, body: { status: 'active' }, operation }),
    deactivate: (id, { request, operation }) => request({ method: 'POST', url: `${at(id)}/status`, body: { status: 'inactive' }, operation }),
  },
} satisfies DataProvider<Product>
