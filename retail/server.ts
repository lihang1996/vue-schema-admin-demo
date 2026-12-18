import Fastify from 'fastify'
import { createAdminServer, ServerLoadError } from '@lh199.123/vue-schema-admin/server'

/** 接口服务入口：RETAIL_ENV 选择 config/config.<环境>.ts，默认 local。 */
const env = process.env['RETAIL_ENV'] ?? 'local'

let server
try {
  server = await createAdminServer({ fastify: Fastify, env })
} catch (error) {
  if (error instanceof ServerLoadError) {
    console.error(error.message)
    process.exit(1)
  }
  throw error
}

const address = await server.listen()
console.log(`[retail] 接口服务已启动：${address}（环境 ${env}，数据 ${String(server.app.config['dataFile'])}）`)

const stop = async () => {
  await server.close()
  process.exit(0)
}
process.once('SIGINT', () => void stop())
process.once('SIGTERM', () => void stop())
