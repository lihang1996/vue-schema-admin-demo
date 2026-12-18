import { defineMiddleware, HttpError } from '@lh199.123/vue-schema-admin/server'
import { WORKSPACE_HEADER } from '../../shared/contract.ts'
import { AuthIdentity } from '../../server/identity.ts'

/**
 * 认证与工作区。受保护的路由都挂上它：先验令牌，再确认用户属于请求头指定的工作区，通过后把身份放进 ctx.state。
 * 它在解析请求体与校验之前运行，所以未登录（401）与不在该工作区（403）都早于其他错误。
 */
export default defineMiddleware((ctx) => {
  const header = ctx.headers['authorization']
  const token = typeof header === 'string' ? header.replace(/^Bearer\s+/i, '') : ''
  const user = token === '' ? null : ctx.app.service.auth.verify(token)
  if (!user) throw new HttpError(401, 'DEMO_E_UNAUTHORIZED', '请先登录')
  const workspace = ctx.headers[WORKSPACE_HEADER]
  if (typeof workspace !== 'string' || workspace === '') throw new HttpError(400, 'DEMO_E_WORKSPACE_REQUIRED', `缺少请求头 ${WORKSPACE_HEADER}`)
  const auth = ctx.app.service.auth.identity(user.id, workspace)
  if (!auth) throw new HttpError(403, 'DEMO_E_FORBIDDEN_WORKSPACE', '你不在这个工作区里')
  ctx.state['auth'] = new AuthIdentity(auth)
})
