import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { writeJsonAtomic } from '../../server/json-file.ts'
import { createSeed } from '../../server/seed.ts'
import { nodeFetch } from './node-fetch.ts'

/**
 * 测试用的真实接口服务与 HTTP 客户端。
 * 进程是真实的 node serve.ts，数据是磁盘上的文件，请求是真实的 HTTP；每个用例用自己的进程与数据，互不干扰。
 */

// 测试从仓库根目录运行（npm test）；happy-dom 环境下 import.meta.url 不是文件地址，所以用当前目录。
const ROOT = process.cwd()
const SERVE = path.join(ROOT, 'serve.ts')

// 接口服务用 Node 原生加载 .ts，需要 .nvmrc 指定的 Node；版本不对时直接说明，而不是抛一串模块加载错误。
const [MAJOR = 0, MINOR = 0] = process.versions.node.split('.').map(Number)
if (MAJOR < 24 || (MAJOR === 24 && MINOR < 14)) {
  throw new Error(`自动化测试需要 .nvmrc 指定的 Node 24.14.0（当前 ${process.versions.node}）：先 nvm use，再运行 npm test`)
}
const START_TIMEOUT_MS = 20_000

export interface Demo {
  readonly url: string
  readonly dataFile: string
  /** 停止进程；临时目录由本函数创建时一并删除。 */
  dispose(): Promise<void>
}

export interface DemoOptions {
  /** 故障注入，例如 drop-response:1。 */
  readonly faults?: string
  /** 使用已有的数据文件（用于重启回读），不再写入初始数据。不传时新建一份初始数据。 */
  readonly dataFile?: string
}

/** 新建一份初始数据，返回文件位置与清理函数。 */
export async function createTempData(): Promise<{ readonly dataFile: string; remove(): Promise<void> }> {
  const dir = await mkdtemp(path.join(tmpdir(), 'vsa-demo-data-'))
  const dataFile = path.join(dir, 'demo.json')
  await writeJsonAtomic(dataFile, createSeed())
  return { dataFile, remove: () => rm(dir, { recursive: true, force: true }) }
}

/** 启动一个真实的 node serve.ts 进程，等它开始监听后返回。 */
export async function startDemo(options: DemoOptions = {}): Promise<Demo> {
  const temp = options.dataFile === undefined ? await createTempData() : null
  const dataFile = options.dataFile ?? temp?.dataFile ?? ''
  const env: NodeJS.ProcessEnv = { ...process.env, VSA_ENV: 'local', VSA_PORT: '0', VSA_DATA_FILE: dataFile, VSA_AUTH_SECRET: 'test-secret-for-k08' }
  delete env['VSA_DEMO_FAULTS']
  if (options.faults !== undefined && options.faults !== '') env['VSA_DEMO_FAULTS'] = options.faults

  const child = spawn(process.execPath, [SERVE], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'] })
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()))
  let output = ''
  const collect = (chunk: string): void => {
    output += chunk
  }
  child.stdout.on('data', collect)
  child.stderr.on('data', collect)

  const url = await new Promise<string>((resolve, reject) => {
    const fail = (message: string): void => {
      clearTimeout(timer)
      reject(new Error(`${message}：\n${output}`))
    }
    const timer = setTimeout(() => fail(`接口服务没有在 ${String(START_TIMEOUT_MS / 1000)} 秒内启动`), START_TIMEOUT_MS)
    child.stdout.on('data', () => {
      const found = /\[demo\] 接口服务已启动：(http:\/\/\S+)/.exec(output)?.[1]
      if (found) {
        clearTimeout(timer)
        resolve(found)
      }
    })
    child.once('exit', (code) => fail(`接口服务启动失败（退出码 ${String(code)}）`))
  })

  return {
    url,
    dataFile,
    async dispose() {
      if (child.exitCode === null) child.kill('SIGTERM')
      const force = setTimeout(() => child.kill('SIGKILL'), 5000)
      await exited
      clearTimeout(force)
      await temp?.remove()
    },
  }
}

export interface CallOptions {
  readonly token?: string
  readonly workspace?: string
  readonly body?: unknown
  /** 写入的操作标识，放进 x-operation-id。 */
  readonly operation?: string
}

export interface CallResult {
  readonly status: number
  readonly text: string
  readonly body: unknown
  readonly headers: Headers
}

/** 发一个真实 HTTP 请求。非 2xx 不抛错，原样返回状态码与响应体；连接被切断时 fetch 抛错。 */
export async function call(demo: Demo, method: string, route: string, options: CallOptions = {}): Promise<CallResult> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (options.token) headers['authorization'] = `Bearer ${options.token}`
  if (options.workspace) headers['x-vsa-workspace'] = options.workspace
  if (options.operation) headers['x-operation-id'] = options.operation
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  const response = await nodeFetch(`${demo.url}${route}`, {
    method,
    headers,
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
  })
  const text = await response.text()
  let body: unknown
  try {
    body = text === '' ? undefined : JSON.parse(text)
  } catch {
    body = undefined
  }
  return { status: response.status, text, body, headers: response.headers }
}

/** 用演示账号登录，返回令牌。 */
export async function login(demo: Demo, username: string, password = 'demo'): Promise<string> {
  const result = await call(demo, 'POST', '/api/v1/auth/login', { body: { username, password } })
  const token = at(result.body, 'token')
  if (result.status !== 200 || typeof token !== 'string') throw new Error(`登录失败：${String(result.status)} ${result.text}`)
  return token
}

/** 按点分路径读取 JSON 里的一个值；路径不存在时返回 undefined。 */
export function at(value: unknown, path: string): unknown {
  let current = value
  for (const key of path.split('.')) {
    if (typeof current !== 'object' || current === null) return undefined
    current = (current as Record<string, unknown>)[key]
  }
  return current
}

/** 直接读磁盘上的数据文件，用来比对持久化记录。 */
export async function readData(demo: Pick<Demo, 'dataFile'>): Promise<unknown> {
  return JSON.parse(await readFile(demo.dataFile, 'utf8')) as unknown
}
