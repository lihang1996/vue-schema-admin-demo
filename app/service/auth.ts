import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { Service } from '@lh199.123/vue-schema-admin/server'
import { ABILITY, isWorkspace, WORKSPACES, type Ability, type SessionInfoDto, type WorkspaceId } from '../../shared/contract.ts'

declare module '@lh199.123/vue-schema-admin/server' {
  interface ServiceMap {
    auth: AuthService
  }
}

export type Role = 'supervisor' | 'operator'

interface DemoUser {
  readonly id: string
  readonly username: string
  readonly name: string
  readonly role: Role
  readonly passwordHash: string
  readonly workspaces: readonly WorkspaceId[]
}

/** 认证通过后挂在请求上下文上的身份：谁、在哪个工作区、在这个工作区里有哪些能力。 */
export interface AuthUser {
  readonly user: { readonly id: string; readonly name: string; readonly role: Role }
  readonly workspace: WorkspaceId
  readonly abilities: readonly Ability[]
}

/**
 * 角色在各工作区拥有的能力（technical-design §11：宿主把角色映射成能力，框架不认识角色名）。
 * - 仓库主管：改名称与分类、调整库存，不能改售价；华东与华南都可进入。
 * - 商品运营：新建、改名称与售价、删除草稿、启停，不能直接调整库存；只在华东。
 */
const ABILITIES: Readonly<Record<Role, Readonly<Partial<Record<WorkspaceId, readonly Ability[]>>>>> = {
  supervisor: {
    east: [ABILITY.view, ABILITY.edit, ABILITY.adjustStock],
    south: [ABILITY.view, ABILITY.adjustStock],
  },
  operator: {
    east: [ABILITY.view, ABILITY.create, ABILITY.edit, ABILITY.priceWrite, ABILITY.remove],
  },
}

/** 演示账号的口令都是 demo，这里只保存口令的摘要。仅供本机演示，不是真实的账号体系。 */
const DEMO_PASSWORD_HASH = '2a97516c354b68848cdbd8f54a226a0a55b21ed138e207ad6c5cbb9c00aa5aea'

const USERS: readonly DemoUser[] = [
  { id: 'u-supervisor', username: 'supervisor', name: '王主管', role: 'supervisor', passwordHash: DEMO_PASSWORD_HASH, workspaces: ['east', 'south'] },
  { id: 'u-operator', username: 'operator', name: '李运营', role: 'operator', passwordHash: DEMO_PASSWORD_HASH, workspaces: ['east'] },
]

const TOKEN_TTL_SECONDS = 8 * 60 * 60

interface Claims {
  readonly uid: string
  readonly iat: number
  readonly exp: number
}

const encode = (text: string): string => Buffer.from(text, 'utf8').toString('base64url')
const decode = (text: string): string => Buffer.from(text, 'base64url').toString('utf8')
const digest = (password: string): Buffer => createHash('sha256').update(password).digest()

export default class AuthService extends Service {
  /** 签名令牌的密钥。没有配置时每次启动随机生成，重启后已登录的会话全部失效。 */
  private readonly secret: string

  constructor(app: ConstructorParameters<typeof Service>[0]) {
    super(app)
    const configured = app.config['authSecret']
    if (configured !== undefined && typeof configured !== 'string') throw new Error('配置 authSecret 必须是字符串')
    this.secret = typeof configured === 'string' && configured !== '' ? configured : randomBytes(32).toString('hex')
  }

  /** 校验账号与口令。成功时签发令牌，并返回第一个工作区下的会话。 */
  login(username: string, password: string): { readonly token: string; readonly session: SessionInfoDto } | null {
    const user = USERS.find((u) => u.username === username)
    const given = digest(password)
    const expected = Buffer.from(user?.passwordHash ?? digest('').toString('hex'), 'hex')
    if (!user || given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    const session = this.sessionFor(user.id, user.workspaces[0] ?? 'east')
    if (!session) return null
    return { token: this.issue(user), session }
  }

  /** 验证令牌：无效、过期或用户已不存在时返回 null。 */
  verify(token: string): AuthUser['user'] | null {
    const [payload, signature, extra] = token.split('.')
    if (!payload || !signature || extra !== undefined) return null
    const given = Buffer.from(signature)
    const expected = Buffer.from(this.sign(payload))
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    try {
      const claims = JSON.parse(decode(payload)) as Partial<Claims>
      if (typeof claims.uid !== 'string' || typeof claims.exp !== 'number') return null
      if (claims.exp * 1000 <= Date.now()) return null
      const user = USERS.find((u) => u.id === claims.uid)
      return user ? { id: user.id, name: user.name, role: user.role } : null
    } catch {
      return null
    }
  }

  /** 用户在该工作区下的身份；不属于该工作区时返回 null。 */
  identity(userId: string, workspace: string): AuthUser | null {
    const user = USERS.find((u) => u.id === userId)
    if (!user || !isWorkspace(workspace) || !user.workspaces.includes(workspace)) return null
    return { user: { id: user.id, name: user.name, role: user.role }, workspace, abilities: ABILITIES[user.role][workspace] ?? [] }
  }

  /** 用户在该工作区下的会话信息，形状与框架的 SessionInfo 一致；不属于该工作区时返回 null。 */
  sessionFor(userId: string, workspace: WorkspaceId): SessionInfoDto | null {
    const auth = this.identity(userId, workspace)
    if (!auth) return null
    return {
      user: auth.user,
      abilities: auth.abilities,
      workspaces: WORKSPACES.filter((w) => this.identity(userId, w.id) !== null),
      workspace,
    }
  }

  private issue(user: DemoUser): string {
    const iat = Math.floor(Date.now() / 1000)
    const payload = encode(JSON.stringify({ uid: user.id, iat, exp: iat + TOKEN_TTL_SECONDS } satisfies Claims))
    return `${payload}.${this.sign(payload)}`
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.secret).update(payload).digest('base64url')
  }
}
