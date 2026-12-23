import { randomBytes } from 'node:crypto'
import { mkdir, open, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * 原子写入 JSON：先把内容写进同目录的临时文件并落盘，再改名覆盖目标。
 * 任何一步失败都会删掉临时文件，目标文件保持原样；读的一方不会读到写了一半的内容。
 * 改名后没有再对目录做 fsync：整机掉电时这一次改名可能没有持久化，重启后回到上一份完整文件，
 * 不会出现半截文件。演示存储只需要这个保证。
 */
export async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true })
  const tmp = `${file}.${String(process.pid)}.${randomBytes(4).toString('hex')}.tmp`
  try {
    await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' })
    const handle = await open(tmp, 'r+')
    try {
      await handle.sync()
    } finally {
      await handle.close()
    }
    await rename(tmp, file)
  } catch (error) {
    await rm(tmp, { force: true }).catch(() => undefined)
    throw error
  }
}
