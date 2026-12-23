// 同时启动接口服务与前端：dev 用 vsa dev（热更新），start 用 vsa preview（先 pnpm build）。
// 前端把 /api/v1/ 转发到接口服务（vsa --api），浏览器看到的是同源地址。
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const mode = process.argv[2] === 'start' ? 'start' : 'dev'
const apiPort = process.env.PORT ?? '7001'
const webPort = process.env.WEB_PORT ?? (mode === 'dev' ? '5173' : '4173')
const vsa = path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'vsa.cmd' : 'vsa')

const children = [
  spawn(process.execPath, [...(mode === 'dev' ? ['--watch-path=app', '--watch-path=lib', '--watch-path=config'] : []), 'server.ts'], { cwd: root, stdio: 'inherit', env: { ...process.env, RETAIL_ENV: process.env.RETAIL_ENV ?? 'local' } }),
  spawn(vsa, [mode === 'dev' ? 'dev' : 'preview', '--port', webPort, '--api', `http://127.0.0.1:${apiPort}`], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' }),
]

let stopping = false
const stop = (code) => {
  if (stopping) return
  stopping = true
  for (const child of children) child.kill('SIGTERM')
  process.exitCode = code
}
for (const child of children) child.on('exit', (code) => stop(code ?? 0))
process.once('SIGINT', () => stop(0))
process.once('SIGTERM', () => stop(0))
