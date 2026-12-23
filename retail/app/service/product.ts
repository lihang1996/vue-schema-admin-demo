import { HttpError, Service } from '@lh199.123/vue-schema-admin/server'
import { storeOf, type Actor } from '../../lib/context.ts'
import type { Product, ProductStatus } from '../../lib/types.ts'

export interface ListInput {
  view: 'main' | 'stock-check'
  page: number
  pageSize: number
  name?: string
  status?: ProductStatus[]
  priceFrom?: number
  priceTo?: number
  sort?: string[]
}

/** 浏览器看到的商品：不带内部版本号，版本另放在详情的 version 里。 */
export type PublicProduct = Omit<Product, 'version'>

export const publicProduct = ({ version: _version, ...rest }: Product): PublicProduct => rest

export default class ProductService extends Service {
  private get store() {
    return storeOf(this.app)
  }

  find(actor: Actor, id: string): Product {
    const found = this.store.data.products[actor.workspace]?.[id]
    if (!found) throw new HttpError(404, 'RETAIL_PRODUCT_NOT_FOUND', `商品 ${id} 不存在或不属于当前工作区`)
    return found
  }

  /** 两个视图共用一个接口：库存巡检的默认条件「启用且库存低于门槛」在这里落实。 */
  list(actor: Actor, input: ListInput): { rows: PublicProduct[]; total: number } {
    const { data } = this.store
    const threshold = data.workspaces[actor.workspace]?.threshold ?? 0
    let rows = Object.values(data.products[actor.workspace] ?? {})
    if (input.view === 'stock-check') rows = rows.filter((p) => p.status === 'active' && p.stock < threshold)
    if (input.name) rows = rows.filter((p) => p.name.includes(input.name ?? ''))
    if (input.status?.length) rows = rows.filter((p) => input.status?.includes(p.status))
    if (input.priceFrom !== undefined) rows = rows.filter((p) => p.price >= (input.priceFrom ?? 0))
    if (input.priceTo !== undefined) rows = rows.filter((p) => p.price <= (input.priceTo ?? 0))
    const order = (input.sort ?? []).map((s) => s.split(':') as [keyof Product, 'asc' | 'desc'])
    rows = [...rows].sort((a, b) => {
      for (const [field, dir] of order) {
        const x = a[field] ?? ''
        const y = b[field] ?? ''
        if (x !== y) return (x < y ? -1 : 1) * (dir === 'asc' ? 1 : -1)
      }
      return a.id < b.id ? -1 : 1
    })
    const start = (input.page - 1) * input.pageSize
    return { rows: rows.slice(start, start + input.pageSize).map(publicProduct), total: rows.length }
  }

  async create(actor: Actor, input: { name: string; category?: string | null; price: number }): Promise<Product> {
    return this.store.write((draft) => {
      const table = (draft.products[actor.workspace] ??= {})
      const next = Math.max(1000, ...Object.keys(table).map((id) => Number(id.slice(2)) || 0)) + 1
      const product: Product = { id: `P-${String(next)}`, name: input.name, category: input.category ?? null, price: input.price, stock: 0, status: 'draft', version: 1, updatedAt: new Date().toISOString() }
      table[product.id] = product
      return product
    })
  }

  /** 带版本的更新：版本不一致返回 409 与最新记录，前端保留草稿并展示新值。改价另需 product.price。 */
  async update(actor: Actor, id: string, input: { version: string; patch: Partial<Pick<Product, 'name' | 'category' | 'price'>> }): Promise<Product> {
    if (input.patch.price !== undefined && !actor.abilities.has('product.price')) {
      throw new HttpError(403, 'RETAIL_PRICE_FORBIDDEN', '当前账号没有改价权限', { fields: [{ path: 'price', message: '没有改价权限' }] })
    }
    return this.store.write((draft) => {
      const product = draft.products[actor.workspace]?.[id]
      if (!product) throw new HttpError(404, 'RETAIL_PRODUCT_NOT_FOUND', `商品 ${id} 不存在或不属于当前工作区`)
      if (String(product.version) !== input.version) {
        throw new HttpError(409, 'VSA_E_CONFLICT', '商品已被他人修改', { latest: { record: publicProduct(product), version: String(product.version) } })
      }
      Object.assign(product, input.patch, { version: product.version + 1, updatedAt: new Date().toISOString() })
      return product
    })
  }

  async setStatus(actor: Actor, id: string, status: 'active' | 'inactive'): Promise<Product> {
    return this.store.write((draft) => {
      const product = draft.products[actor.workspace]?.[id]
      if (!product) throw new HttpError(404, 'RETAIL_PRODUCT_NOT_FOUND', `商品 ${id} 不存在或不属于当前工作区`)
      if (product.status === status) throw new HttpError(422, 'RETAIL_STATUS_UNCHANGED', status === 'active' ? '商品已经是启用状态' : '商品已经停用')
      Object.assign(product, { status, version: product.version + 1, updatedAt: new Date().toISOString() })
      return product
    })
  }

  async remove(actor: Actor, id: string): Promise<void> {
    await this.store.write((draft) => {
      const product = draft.products[actor.workspace]?.[id]
      if (!product) throw new HttpError(404, 'RETAIL_PRODUCT_NOT_FOUND', `商品 ${id} 不存在或不属于当前工作区`)
      if (product.status !== 'draft') throw new HttpError(422, 'RETAIL_NOT_DRAFT', '只能删除草稿商品；已上架的商品请先停用')
      delete draft.products[actor.workspace]?.[id]
    })
  }
}
