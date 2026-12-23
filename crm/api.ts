import type { IncomingMessage, ServerResponse } from 'node:http'
import { randomUUID } from 'node:crypto'

// 本地模拟 SSO，两个组织故意复用客户编号。所有授权和脱敏都在 HTTP 边界执行。
function team(prefix: string) {
  return Array.from({ length: 43 }, (_, i) => ({
    customerNo: ['00123', '123'][i] ?? String(200 + i),
    name: prefix + (['云杉商贸', '远帆物流'][i] ?? '合作客户 ' + (i + 1)),
    phone: String(13800001000 + i),
    owner: 'a1',
    version: 1,
    pending: '',
  }))
}
type Customer = ReturnType<typeof team>[number]
const project = (row: Customer) => ({ ...row, phone: row.phone.slice(0, 3) + '****' + row.phone.slice(-4) })
export function crmApi() {
  const data = { sales: team('华东 · '), guest: team('华南 · ') }
  const sessions = new Map<string, { role: keyof typeof data; expires: number }>()
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'no-store')
    const { pathname, searchParams: q } = new URL(req.url ?? '/', 'http://localhost')
    const send = (status: number, payload: unknown) => {
      res.writeHead(status)
      res.end(JSON.stringify(payload))
    }
    const fail = (status: number, detail: string) => send(status, { problem: { detail } })
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? ''
    const method = req.method
    if (method === 'POST' && pathname === '/session') {
      const role = q.get('role')
      if (role !== 'sales' && role !== 'guest') return fail(400, '无效身份')
      const key = randomUUID()
      sessions.set(key, { role, expires: Date.now() + 1800000 })
      return send(200, { key, role })
    }
    const session = sessions.get(token)
    if (!session || session.expires <= Date.now()) {
      sessions.delete(token)
      return fail(401, '请重新登录')
    }
    if (method === 'DELETE' && pathname === '/session') {
      sessions.delete(token)
      return send(200, {})
    }
    if (method === 'GET' && pathname === '/session') return send(200, { role: session.role })
    const rows = data[session.role]
    if (method === 'GET' && pathname === '/export') return send(200, rows.map(project))
    if (method === 'GET' && pathname === '/customers') {
      const offset = Number(q.get('offset')),
        limit = Number(q.get('limit'))
      if (!Number.isSafeInteger(offset) || offset < 0 || ![20, 50, 100].includes(limit))
        return fail(400, '分页无效')
      const matches = rows.filter((r) => r.name.includes(q.get('name') ?? ''))
      return send(200, {
        payload: { items: matches.slice(offset, offset + limit).map(project), count: matches.length },
      })
    }
    const row = rows.find((r) => pathname === '/customers/' + r.customerNo)
    if (!row) return fail(404, '客户不存在')
    if (method === 'GET') return send(200, project(row))
    if (session.role !== 'sales' || method !== 'PATCH') return fail(403, '只读账号')
    try {
      let raw = ''
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 1024) return fail(413, '请求过大')
      }
      const body = JSON.parse(raw)
      if (
        Object.keys(body).some((k) => !['owner', 'version'].includes(k)) ||
        typeof body.owner !== 'string' ||
        !['a1', 'a2', 'b1'].includes(body.owner)
      )
        return fail(422, '负责人无效')
      if (body.version !== String(row.version) || row.pending) return fail(409, '版本过期或正在审批')
      // 发起转移只写待审批人，不能直接改变归属。
      row.pending = body.owner
      row.version++
      return send(200, project(row))
    } catch {
      return fail(400, '请求格式无效')
    }
  }
}
