import { shallowRef } from 'vue'
export const teams = [
  {
    name: '销售一组',
    people: [
      { id: 'a1', name: '林青' },
      { id: 'a2', name: '王宁' },
    ],
  },
  { name: '销售二组', people: [{ id: 'b1', name: '沈遥' }] },
]
export const member = (id: string) => teams.flatMap((t) => t.people).find((p) => p.id === id)?.name
export type Account = { key: string; role: 'sales' | 'guest' }
export const account = shallowRef<Account>()
export class Problem extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}
export function logout() {
  const previous = account.value
  account.value = undefined
  const url = new URL(location.href)
  url.searchParams.delete('vsa.customers')
  history.replaceState(history.state, '', url)
  if (previous)
    void fetch('/crm-api/session', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer ' + previous.key },
    }).catch(() => {})
}
export async function request<T>(user: Account, path: string, init: RequestInit = {}): Promise<T> {
  if (account.value !== user) throw new DOMException('会话已更换', 'AbortError')
  const response = await fetch('/crm-api/' + path, {
    ...init,
    headers: { Authorization: 'Bearer ' + user.key, 'Content-Type': 'application/json' },
  })
  const data = await response.json()
  if (account.value !== user) throw new DOMException('会话已更换', 'AbortError')
  if (response.status === 401) logout()
  if (!response.ok) throw new Problem(response.status, data.problem.detail)
  return data
}
