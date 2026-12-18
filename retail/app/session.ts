import type { SessionInfo, SessionSource } from '@lh199.123/vue-schema-admin/pages'
import config from '../config/config.default'

/**
 * 会话来源：令牌放在 localStorage（同一浏览器的标签页共用登录），工作区放在 sessionStorage（每个标签页各选各的）。
 * 每个请求都带上 x-workspace，服务端按它判定数据范围与能力。
 */
const TOKEN = 'retail.token'
const WORKSPACE = 'retail.workspace'
const url = (path: string) => `${config.apiBase ?? '/api/v1/'}${path}`

function headers(workspace: string | null): Record<string, string> {
  const token = localStorage.getItem(TOKEN)
  if (!token) return {}
  return { authorization: `Bearer ${token}`, ...(workspace ? { 'x-workspace': workspace } : {}) }
}

async function read(workspace: string | null, signal: AbortSignal): Promise<SessionInfo | null> {
  if (!localStorage.getItem(TOKEN)) return null
  const response = await fetch(url('session'), { headers: headers(workspace), signal })
  if (response.status === 401) {
    localStorage.removeItem(TOKEN)
    return null
  }
  // 记住的工作区已无权限（例如换了账号）：退回账号的默认工作区。
  if (response.status === 403 && workspace) {
    sessionStorage.removeItem(WORKSPACE)
    return read(null, signal)
  }
  if (!response.ok) throw new Error(`读取登录状态失败（HTTP ${String(response.status)}）`)
  const info = (await response.json()) as SessionInfo & { workspace: string }
  sessionStorage.setItem(WORKSPACE, info.workspace)
  return info
}

export const session: SessionSource = {
  load: ({ signal }) => read(sessionStorage.getItem(WORKSPACE), signal),
  headers: () => headers(sessionStorage.getItem(WORKSPACE)),
  async switchWorkspace(id, { signal }) {
    const response = await fetch(url('session'), { headers: headers(id), signal })
    if (!response.ok) throw new Error(response.status === 403 ? '当前账号没有这个工作区的权限' : `切换失败（HTTP ${String(response.status)}）`)
    const info = (await response.json()) as SessionInfo
    sessionStorage.setItem(WORKSPACE, id)
    return info
  },
  login() {
    window.location.assign(`${import.meta.env.BASE_URL}login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`)
  },
}
