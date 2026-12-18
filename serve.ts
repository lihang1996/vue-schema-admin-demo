import Fastify from 'fastify'
import { createAdminServer, type FastifyFactory, type FastifyOptions } from '@lh199.123/vue-schema-admin/server'
import { armDropResponse, parseFaults, type DropResponseFault } from './server/faults.ts'

/**
 * 接口服务入口：node serve.ts（由 npm run server 启动，会读取 .env）。
 * 装配顺序、校验、统一错误体与资源释放由框架完成；这里只做三件事：
 * 提供 Fastify 工厂、按需挂上演示用的故障注入、监听并在退出时关闭。
 */
const faults = parseFaults(process.env['VSA_DEMO_FAULTS'])
const dropFault: DropResponseFault | null = faults ? { remaining: faults.dropResponse, dropped: [] } : null

const fastify: FastifyFactory = (options: FastifyOptions) => {
  const instance = Fastify(options)
  if (dropFault) armDropResponse(instance, dropFault)
  return instance
}

const server = await createAdminServer({ fastify, env: process.env['VSA_ENV'] ?? 'local' })
const address = await server.listen()
console.log(`[demo] 接口服务已启动：${address}`)
if (dropFault) console.log(`[demo] 故障注入已启用：接下来的 ${String(dropFault.remaining)} 次库存调整在落库后丢弃响应`)

let closing = false
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    if (closing) return
    closing = true
    void server
      .close()
      .catch((error: unknown) => {
        console.error('[demo] 关闭时出错：', error)
        process.exitCode = 1
      })
      .finally(() => process.exit(process.exitCode ?? 0))
  })
}
