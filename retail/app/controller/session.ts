import { Controller, type RequestContext } from '@lh199.123/vue-schema-admin/server'
import { actorOf } from '../../lib/context.ts'

export default class SessionController extends Controller {
  async login(ctx: RequestContext<{ user: string; password: string }>) {
    ctx.status(201)
    return this.service.session.login(ctx.body.user, ctx.body.password)
  }

  current(ctx: RequestContext) {
    return this.service.session.describe(actorOf(ctx))
  }

  async logout(ctx: RequestContext) {
    actorOf(ctx)
    await this.service.session.logout(String(ctx.headers.authorization).slice(7))
  }

  health() {
    return { ok: true }
  }
}
