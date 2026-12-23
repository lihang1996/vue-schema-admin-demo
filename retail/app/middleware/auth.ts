import { defineMiddleware, HttpError } from '@lh199.123/vue-schema-admin/server'
import { storeOf, type Actor } from '../../lib/context.ts'

/** 不需要登录的接口：登录本身、健康检查、演示工具（演示工具另由配置开关控制）。 */
const PUBLIC = [/^POST \/api\/v1\/session$/, /^GET \/api\/v1\/health$/, /^POST \/api\/v1\/_demo\//]

/**
 * 认证与工作区：Bearer 令牌换成用户；x-workspace 指定本次请求的工作区（缺省为用户的第一个工作区）。
 * 用户不属于该工作区时直接 403，读取、写入、回执核实都经过这里，所以跨区访问各自被拒绝。
 */
export default defineMiddleware((ctx) => {
  const route = `${ctx.method} ${ctx.url.split('?')[0] ?? ''}`
  if (PUBLIC.some((p) => p.test(route))) return
  const store = storeOf(ctx.app)
  const header = ctx.headers.authorization
  const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : null
  const user = token ? store.data.users[store.data.sessions[token]?.user ?? ''] : undefined
  if (!user) throw new HttpError(401, 'VSA_E_UNAUTHORIZED', '登录已过期，请重新登录')
  const asked = ctx.headers['x-workspace']
  const workspace = typeof asked === 'string' && asked !== '' ? asked : Object.keys(user.workspaces)[0]
  const abilities = workspace ? user.workspaces[workspace] : undefined
  if (!workspace || !abilities || !store.data.workspaces[workspace]) {
    const label = workspace ? (store.data.workspaces[workspace]?.label ?? workspace) : '任何工作区'
    throw new HttpError(403, 'RETAIL_WORKSPACE_FORBIDDEN', `当前账号没有${label}的访问权限`)
  }
  const actor: Actor = { user, workspace, abilities: new Set(abilities) }
  ctx.state['actor'] = actor
})
