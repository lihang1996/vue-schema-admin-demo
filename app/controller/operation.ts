import { Controller, type RequestContext } from '@lh199.123/vue-schema-admin/server'
import { authOf } from '../../server/identity.ts'

/** 按操作标识查回执。结果未知时，页面用它核实那次写入有没有生效。 */
export default class OperationController extends Controller {
  show(ctx: RequestContext) {
    const operation = ctx.params['operation']
    if (operation === undefined) throw new Error('请求缺少路径参数 operation')
    return this.service.product.receipt(authOf(ctx), operation)
  }
}
