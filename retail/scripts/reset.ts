// 恢复初始数据：服务停止时运行。服务运行中请改用演示工具接口 POST /api/v1/_demo/reset。
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { Store } from '../lib/store.ts'

const file = path.resolve(process.env['DATA_FILE'] ?? 'data/retail.json')
await rm(file, { force: true })
await Store.open(file)
console.log(`[retail] 已写入初始数据：${file}`)
