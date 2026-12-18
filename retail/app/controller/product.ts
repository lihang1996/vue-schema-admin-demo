import { Controller, type RequestContext } from '@lh199.123/vue-schema-admin/server'
import { need } from '../../lib/context.ts'
import { publicProduct, type ListInput } from '../service/product.ts'

type Params = { id: string }

export default class ProductController extends Controller {
  list(ctx: RequestContext) {
    return this.service.product.list(need(ctx, 'product.view'), ctx.query as unknown as ListInput)
  }

  show(ctx: RequestContext) {
    const product = this.service.product.find(need(ctx, 'product.view'), (ctx.params as Params).id)
    return { record: publicProduct(product), version: String(product.version) }
  }

  async create(ctx: RequestContext<{ name: string; category?: string | null; price: number }>) {
    const product = await this.service.product.create(need(ctx, 'product.create'), ctx.body)
    ctx.status(201)
    return { id: product.id, record: publicProduct(product) }
  }

  async update(ctx: RequestContext<{ version: string; patch: { name?: string; category?: string | null; price?: number } }>) {
    const product = await this.service.product.update(need(ctx, 'product.edit'), (ctx.params as Params).id, ctx.body)
    return { record: publicProduct(product), version: String(product.version) }
  }

  async setStatus(ctx: RequestContext<{ status: 'active' | 'inactive' }>) {
    const product = await this.service.product.setStatus(need(ctx, 'product.edit'), (ctx.params as Params).id, ctx.body.status)
    return { record: publicProduct(product), version: String(product.version) }
  }

  async remove(ctx: RequestContext) {
    await this.service.product.remove(need(ctx, 'product.remove'), (ctx.params as Params).id)
  }
}
