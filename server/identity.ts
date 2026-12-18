import type { RequestContext } from '@lh199.123/vue-schema-admin/server'
import type { AuthUser } from '../app/service/auth.ts'

/**
 * 放进 ctx.state 的身份包装。auth 中间件构造它，控制器用 authOf 取回；
 * 靠类本身区分类别，不需要对 ctx.state 里的 unknown 做类型断言。
 */
export class AuthIdentity {
  readonly value: AuthUser

  constructor(value: AuthUser) {
    this.value = value
  }
}

/** 取出中间件放好的身份。没有经过 auth 中间件时直接报错，而不是返回一个空身份。 */
export function authOf(ctx: RequestContext): AuthUser {
  const value = ctx.state['auth']
  if (!(value instanceof AuthIdentity)) throw new Error('这个路由需要先经过 auth 中间件')
  return value.value
}
