import { request, type IncomingMessage } from 'node:http'

/**
 * 测试环境里的真实网络请求。happy-dom 自带的 fetch 不能访问本机端口，
 * 这里用 node:http 实现框架请求客户端需要的最小子集：状态码、响应头、正文、取消；
 * 连接被切断或无法连接时抛出错误，与浏览器里 fetch 的表现一致。
 * 页面里的相对路径（/api/…）按 origin 补全，模拟页面与接口同源。
 */
export function nodeFetch(url: string, init: RequestInit = {}): Promise<Response> {
  return new Promise((resolve, reject) => {
    const req = request(new URL(url), { method: init.method ?? 'GET', headers: flatten(init.headers) }, (res: IncomingMessage) => {
      const chunks: Buffer[] = []
      res.on('data', (chunk: Buffer) => chunks.push(chunk))
      res.on('error', reject)
      res.on('end', () => {
        const headers = new Headers()
        for (const [name, value] of Object.entries(res.headers)) {
          if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value)
        }
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(new Response(text === '' ? null : text, { status: res.statusCode ?? 0, headers }))
      })
    })
    req.on('error', reject)
    init.signal?.addEventListener('abort', () => req.destroy(Object.assign(new Error('The operation was aborted'), { name: 'AbortError' })), { once: true })
    if (typeof init.body === 'string') req.write(init.body)
    req.end()
  })
}

function flatten(headers: RequestInit['headers'] | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  new Headers(headers).forEach((value, name) => {
    out[name] = value
  })
  return out
}
