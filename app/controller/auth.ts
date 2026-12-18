import { Controller, HttpError, type RequestContext } from '@lh199.123/vue-schema-admin/server'
import { isWorkspace, type SessionInfoDto } from '../../shared/contract.ts'
import { authOf } from '../../server/identity.ts'

/** 登录与会话。登录接口不经过 auth 中间件，其余接口都要。 */
export default class AuthController extends Controller {
  login(ctx: RequestContext<{ readonly username: string; readonly password: string }>) {
    const result = this.service.auth.login(ctx.body.username, ctx.body.password)
    if (!result) throw new HttpError(401, 'DEMO_E_LOGIN_FAILED', '账号或口令不对')
    return result
  }

  /** 当前身份在请求头指定工作区下的会话：能力与可切换的工作区由服务端给出。 */
  session(ctx: RequestContext) {
    const auth = authOf(ctx)
    return confirmed(this.service.auth.sessionFor(auth.user.id, auth.workspace))
  }

  /** 切换工作区：由服务端确认资格，返回新工作区下的会话；没有资格时 403。 */
  workspace(ctx: RequestContext<{ readonly workspace: string }>) {
    const target = ctx.body.workspace
    if (!isWorkspace(target)) throw new HttpError(403, 'DEMO_E_FORBIDDEN_WORKSPACE', '你不在这个工作区里')
    return confirmed(this.service.auth.sessionFor(authOf(ctx).user.id, target))
  }

  /** 供脚本探测服务是否在运行，不需要登录。 */
  health() {
    return { ok: true }
  }
}

function confirmed(session: SessionInfoDto | null): SessionInfoDto {
  if (!session) throw new HttpError(403, 'DEMO_E_FORBIDDEN_WORKSPACE', '你不在这个工作区里')
  return session
}
