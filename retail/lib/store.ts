import { existsSync } from 'node:fs'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { seed } from './seed.ts'
import type { Data } from './types.ts'

/**
 * JSON 文件存储：所有写入排成一队，在副本上修改，写盘（临时文件 + 改名）成功后才生效并返回。
 * 因此「响应已返回」一定意味着「已落盘」，重启后读回的就是最后一次成功写入。
 * 演示规模足够；换成数据库时保留 write() 的语义（事务 + 串行化同一商品）即可。
 */
export class Store {
  readonly file: string
  #data: Data
  #queue: Promise<unknown> = Promise.resolve()

  private constructor(file: string, data: Data) {
    this.file = file
    this.#data = data
  }

  static async open(file: string): Promise<Store> {
    if (!existsSync(file)) await persist(file, seed())
    const data = JSON.parse(await readFile(file, 'utf8')) as Data
    if (data.schema !== 1) throw new Error(`[retail] 数据文件 ${file} 的格式版本是 ${String(data.schema)}，需要 1；运行 pnpm reset 重新初始化`)
    return new Store(file, data)
  }

  /** 只读视图。不要修改它，写入走 write()。 */
  get data(): Readonly<Data> {
    return this.#data
  }

  write<T>(change: (draft: Data) => T): Promise<T> {
    const run = this.#queue.then(async () => {
      const draft = structuredClone(this.#data)
      const result = change(draft)
      await persist(this.file, draft)
      this.#data = draft
      return result
    })
    this.#queue = run.catch(() => undefined)
    return run
  }

  /** 恢复初始数据（演示工具）。排在已提交的写入之后执行；保留登录会话，已打开的页面不用重新登录。 */
  reset(): Promise<void> {
    return this.write((draft) => {
      Object.assign(draft, seed(), { sessions: draft.sessions })
    })
  }

  /** 等待排队中的写入完成（关闭服务时调用）。 */
  async close(): Promise<void> {
    await this.#queue
  }
}

async function persist(file: string, data: Data): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true })
  const temp = `${file}.${String(process.pid)}.tmp`
  await writeFile(temp, `${JSON.stringify(data, null, 1)}\n`)
  await rename(temp, file)
}
