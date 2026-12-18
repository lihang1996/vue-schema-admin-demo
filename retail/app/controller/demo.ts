import { Controller, HttpError, type RequestContext } from '@lh199.123/vue-schema-admin/server'
import { storeOf } from '../../lib/context.ts'
import { faults } from '../service/inventory.ts'

/**
 * 演示工具：重置数据、注入「提交后丢响应」故障。只有配置 demoTools: true（config.local.ts）时可用，
 * 生产配置里关闭，接口返回 404，与不存在的路由一样。
 */
export default class DemoController extends Controller {
  private guard(): void {
    if (this.config['demoTools'] !== true) throw new HttpError(404, 'VSA_E_NOT_FOUND', '接口不存在')
  }

  async reset() {
    this.guard()
    faults.dropNextAdjustment = false
    await storeOf(this.app).reset()
    return { ok: true }
  }

  faults(ctx: RequestContext<{ dropNextAdjustment: boolean }>) {
    this.guard()
    faults.dropNextAdjustment = ctx.body.dropNextAdjustment
    return { ...faults }
  }
}
