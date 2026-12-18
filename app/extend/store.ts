import { readFile } from 'node:fs/promises'
import { defineExtend } from '@lh199.123/vue-schema-admin/server'
import { writeJsonAtomic } from '../../server/json-file.ts'
import type { DemoDatabase } from '../../server/seed.ts'

declare module '@lh199.123/vue-schema-admin/server' {
  interface ServerApp {
    /** 演示数据的 JSON 文件存储，见 app/extend/store.ts。 */
    readonly store: JsonStore
  }
}

/**
 * JSON 文件存储：启动时整份读入内存，之后读取走内存。
 *
 * 写入通过 transact 串行执行：先深拷贝一份，在副本上修改，把副本原子地写回磁盘，最后才切换内存。
 * 所以只要请求拿到了响应，数据就一定已经在磁盘上；修改过程抛错或落盘失败时，内存与磁盘都保持原样。
 */
export class JsonStore {
  readonly file: string
  private data: DemoDatabase
  private queue: Promise<unknown> = Promise.resolve()

  private constructor(file: string, data: DemoDatabase) {
    this.file = file
    this.data = data
  }

  /** 读取并校验数据文件。文件不存在或格式不对时抛错，由装配阶段报告出来。 */
  static async open(file: string): Promise<JsonStore> {
    let text: string
    try {
      text = await readFile(file, 'utf8')
    } catch (error) {
      throw new Error(`读不到演示数据文件 ${file}：先运行 npm run data:init（${error instanceof Error ? error.message : String(error)}）`)
    }
    const data = validate(JSON.parse(text) as unknown, file)
    return new JsonStore(file, data)
  }

  /** 当前数据的只读视图。事务里不要用它取数据，要用传给回调的副本。 */
  read(): Readonly<DemoDatabase> {
    return this.data
  }

  /**
   * 串行执行一次修改。fn 在副本上同步修改并返回结果；落盘成功后才切换内存。
   * fn 抛错或落盘失败时，这次修改完全不生效。
   */
  transact<T>(fn: (draft: DemoDatabase) => T): Promise<T> {
    const run = this.queue.then(async () => {
      const draft = structuredClone(this.data)
      const result = fn(draft)
      await writeJsonAtomic(this.file, draft)
      this.data = draft
      return result
    })
    this.queue = run.catch(() => undefined)
    return run
  }

  /** 等在途的写入结束后再关闭。 */
  async close(): Promise<void> {
    await this.queue
  }
}

function validate(value: unknown, file: string): DemoDatabase {
  const fail = (reason: string): never => {
    throw new Error(`演示数据文件 ${file} 格式不正确：${reason}。运行 npm run data:reset 重新生成`)
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return fail('顶层应为对象')
  const v = value as { format?: unknown; seededAt?: unknown; workspaces?: unknown }
  if (v.format !== 1) return fail(`format 应为 1，当前为 ${String(v.format)}`)
  if (typeof v.seededAt !== 'string' || typeof v.workspaces !== 'object' || v.workspaces === null) return fail('缺少 seededAt 或 workspaces')
  for (const [id, scope] of Object.entries(v.workspaces as Record<string, unknown>)) {
    const s = scope as { products?: unknown; ledger?: unknown; operations?: unknown; seq?: unknown }
    if (!Array.isArray(s.products) || !Array.isArray(s.ledger) || typeof s.operations !== 'object' || s.operations === null || typeof s.seq !== 'number') {
      return fail(`工作区 ${id} 的内容不完整`)
    }
  }
  return value as DemoDatabase
}

export default defineExtend((app) => JsonStore.open(resolveDataFile(app.root, app.config['dataFile'])))

function resolveDataFile(root: string, setting: unknown): string {
  if (typeof setting !== 'string' || setting === '') throw new Error('缺少数据文件配置 dataFile：在 config/config.<env>.ts 或环境变量 VSA_DATA_FILE 中设置')
  return setting.startsWith('/') ? setting : `${root}/${setting}`
}
