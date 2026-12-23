import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { HttpError, Service } from '@lh199.123/vue-schema-admin/server'
import type { Actor } from '../../lib/context.ts'
import { storeOf } from '../../lib/context.ts'

export default class SessionService extends Service {
  async login(account: string, password: string): Promise<{ token: string; user: { id: string; name: string } }> {
    const store = storeOf(this.app)
    const user = store.data.users[account]
    const ok = user !== undefined && timingSafeEqual(Buffer.from(user.passwordHash, 'hex'), scryptSync(password, user.salt, 32))
    if (!user || !ok) throw new HttpError(401, 'RETAIL_LOGIN_FAILED', '账号或密码不正确', { fields: [{ path: 'password', message: '账号或密码不正确' }] })
    const token = randomBytes(24).toString('base64url')
    await store.write((draft) => {
      draft.sessions[token] = { user: user.id, createdAt: new Date().toISOString() }
    })
    return { token, user: { id: user.id, name: user.name } }
  }

  async logout(token: string): Promise<void> {
    await storeOf(this.app).write((draft) => {
      delete draft.sessions[token]
    })
  }

  /** 前端 SessionSource.load 的返回形状。 */
  describe(actor: Actor) {
    const { workspaces } = storeOf(this.app).data
    return {
      user: { id: actor.user.id, name: actor.user.name },
      role: actor.user.role,
      abilities: [...actor.abilities],
      workspaces: Object.keys(actor.user.workspaces).map((id) => ({ id, label: workspaces[id]?.label ?? id })),
      workspace: actor.workspace,
    }
  }
}
