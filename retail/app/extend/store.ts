import path from 'node:path'
import { defineExtend } from '@lh199.123/vue-schema-admin/server'
import { Store } from '../../lib/store.ts'

/** app.store：服务启动时打开数据文件（不存在则写入初始数据），关闭时等排队的写入落盘。 */
export default defineExtend(async (app) => Store.open(path.resolve(app.root, String(app.config['dataFile'] ?? 'data/retail.json'))))
