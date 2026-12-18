import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { createSeed } from '../server/seed.ts'
import { writeJsonAtomic } from '../server/json-file.ts'

/**
 * 演示数据的初始化与重置。
 *   npm run data:init    数据文件不存在时写入初始数据；已存在时不改动
 *   npm run data:reset   恢复初始数据（服务必须已停止）
 * 文件位置与环境变量 VSA_DATA_FILE 一致，默认 data/demo.json。
 */
const [command] = process.argv.slice(2)
const file = resolve(process.env['VSA_DATA_FILE'] ?? 'data/demo.json')
const port = Number(process.env['VSA_PORT'] ?? '7001')

if (command !== 'init' && command !== 'reset') {
  console.error('用法：node scripts/data.ts <init|reset>')
  process.exit(2)
}

if (command === 'init' && existsSync(file)) {
  console.log(`数据文件已存在，没有改动：${file}。要恢复初始数据请运行 npm run data:reset`)
  process.exit(0)
}

if (command === 'reset') {
  // 服务运行时把数据放在内存里，直接改文件会让两边不一致，所以先确认它已经停止。
  const running = await fetch(`http://127.0.0.1:${String(port)}/api/v1/health`, { signal: AbortSignal.timeout(1500) })
    .then((response) => response.ok)
    .catch(() => false)
  if (running) {
    console.error(`接口服务正在运行（端口 ${String(port)}）。先停止服务，再运行 npm run data:reset。`)
    process.exit(1)
  }
}

await writeJsonAtomic(file, createSeed())
console.log(`${command === 'init' ? '已初始化' : '已重置'}演示数据：${file}`)
