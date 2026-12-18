import type { SessionInfo, SessionSource } from '@lh199.123/vue-schema-admin/pages'
import config from '../config/config.default'
import { API_BASE, WORKSPACE_HEADER, isWorkspace } from '../shared/contract.ts'

/**
 * 会话来源（宿主职责）：登录页把令牌与当前工作区放在 sessionStorage，这里读取并随请求带上。
 * 凭证只在发送时附加，不进入配置、查询键与地址栏。
 */
const TOKEN_KEY = 'vsa-demo.token'
const WORKSPACE_KEY = 'vsa-demo.workspace'

function token(): string | null {
  return sessionStorage.getItem(TOKEN_KEY)
}

function currentWorkspace(): string | null {
  const saved = sessionStorage.getItem(WORKSPACE_KEY)
  return saved !== null && isWorkspace(saved) ? saved : null
}

function authHeaders(workspace: string | null): Record<string, string> {
  const bearer = token()
  return {
    ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
    ...(workspace ? { [WORKSPACE_HEADER]: workspace } : {}),
  }
}

/** 在边界上校验接口返回的会话：逐项确认类型，再交给框架。 */
function toSessionInfo(value: unknown): SessionInfo {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new Error('会话格式不正确')
  const { user, abilities, workspaces, workspace } = value as Record<string, unknown>
  if (typeof user !== 'object' || user === null) throw new Error('会话里缺少用户信息')
  const { id, name } = user as Record<string, unknown>
  if (typeof id !== 'string' || typeof name !== 'string') throw new Error('会话里缺少用户信息')
  if (!Array.isArray(abilities) || !abilities.every((a) => typeof a === 'string')) throw new Error('会话里的能力列表不正确')
  if (!Array.isArray(workspaces) || !workspaces.every((w) => typeof w === 'object' && w !== null)) throw new Error('会话里的工作区列表不正确')
  const places = workspaces.map((w) => (w as Record<string, unknown>))
  if (!places.every((w) => typeof w['id'] === 'string' && typeof w['label'] === 'string')) throw new Error('会话里的工作区列表不正确')
  if (typeof workspace !== 'string') throw new Error('会话里缺少当前工作区')
  return {
    user: { id, name },
    abilities: abilities as string[],
    workspaces: places.map((w) => ({ id: w['id'] as string, label: w['label'] as string })),
    workspace,
  }
}

export const session: SessionSource = {
  /** 读取当前会话。令牌无效时清掉它并返回 null（未登录）；接口服务不可达时抛错，由框架显示可重试的状态。 */
  async load({ signal }) {
    const workspace = currentWorkspace()
    if (token() === null || workspace === null) return null
    const response = await fetch(`${API_BASE}v1/session`, { signal, headers: authHeaders(workspace) })
    if (response.status === 401) {
      sessionStorage.removeItem(TOKEN_KEY)
      return null
    }
    if (!response.ok) throw new Error(`读取会话失败（HTTP ${String(response.status)}）`)
    return toSessionInfo(await response.json())
  },

  /** 框架的请求客户端在每次发送前调用它。 */
  headers: () => authHeaders(currentWorkspace()),

  /** 切换工作区由服务端确认资格；被拒绝时抛错，框架保留原工作区并给出失败状态。 */
  async switchWorkspace(id, { signal }) {
    const response = await fetch(`${API_BASE}v1/session/workspace`, {
      method: 'POST',
      signal,
      headers: { ...authHeaders(currentWorkspace() ?? id), 'content-type': 'application/json' },
      body: JSON.stringify({ workspace: id }),
    })
    if (response.status === 403) throw new Error('没有这个工作区的权限')
    if (!response.ok) throw new Error(`切换工作区失败（HTTP ${String(response.status)}）`)
    const info = toSessionInfo(await response.json())
    sessionStorage.setItem(WORKSPACE_KEY, info.workspace ?? id)
    return info
  },

  /** 未登录或登录过期时，「去登录」跳到登录页，登录后回到当前地址。 */
  login() {
    location.assign(`${config.base}login.html?next=${encodeURIComponent(`${location.pathname}${location.search}`)}`)
  },
}
