import { HttpError, type RequestContext, type ServerApp } from '@lh199.123/vue-schema-admin/server'
import type { Store } from './store.ts'
import type { User } from './types.ts'

/** 认证中间件写入 ctx.state.actor：当前用户、本次请求的工作区、该工作区下的能力。 */
export interface Actor {
  readonly user: User
  readonly workspace: string
  readonly abilities: ReadonlySet<string>
}

export function storeOf(app: ServerApp): Store {
  return app['store'] as Store
}

export function actorOf(ctx: RequestContext<unknown>): Actor {
  const actor = ctx.state['actor'] as Actor | undefined
  if (!actor) throw new HttpError(401, 'VSA_E_UNAUTHORIZED', '请先登录')
  return actor
}

/** 每个读写接口都在服务端判定能力，前端隐藏按钮只是体验，不是权限。 */
export function need(ctx: RequestContext<unknown>, ability: string, message?: string): Actor {
  const actor = actorOf(ctx)
  if (!actor.abilities.has(ability)) {
    const label = storeOf(ctx.app).data.workspaces[actor.workspace]?.label ?? actor.workspace
    throw new HttpError(403, 'RETAIL_FORBIDDEN', message ?? `当前账号在${label}没有 ${ability} 权限`)
  }
  return actor
}
