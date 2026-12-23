import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * 入口约定：框架样式表只在应用入口引入一次，并由入口创建、挂载实例。
 * T7.2 曾经因为拆分入口时漏掉这一行导入，页面在开发服务上失去了全部样式，而组件测试用的是 createDemoApp，发现不了。
 * 这里直接检查入口源码，把它变成会失败的测试。
 */
const STYLE_IMPORT = "import '@lh199.123/vue-schema-admin/style.css'"

function sources(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ts|vue)$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))
}

describe('应用入口', () => {
  it('app/main.ts 引入框架样式表，并挂载 createDemoApp 创建的实例', () => {
    const entry = readFileSync('app/main.ts', 'utf8')
    expect(entry).toContain(STYLE_IMPORT)
    expect(entry).toContain("createDemoApp().mount('#app')")
  })

  it('框架样式表只被引入一次（重复引入会让样式体积翻倍）', () => {
    const importers = sources('app').filter((file) => readFileSync(file, 'utf8').includes(STYLE_IMPORT))
    expect(importers).toEqual([join('app', 'main.ts')])
  })

  it('接线函数注册了模型里的两个面板', () => {
    const wiring = readFileSync('app/create-app.ts', 'utf8')
    expect(wiring).toContain("'adjust-stock': AdjustStockPanel")
    expect(wiring).toContain("'stock-ledger': StockLedgerPanel")
    expect(wiring).toContain("import.meta.glob('/model/**/*.ts', { eager: true })")
    expect(wiring).toContain("import.meta.glob('/app/api/*.ts', { eager: true })")
  })

  it('登录页与前端代码约定相同：接口前缀、存储键与登录后的首页', () => {
    // 登录页是静态文件，不经过打包，这几个值是手工抄过去的；这里守住它们与前端代码一致
    const html = readFileSync('public/login.html', 'utf8')
    const session = readFileSync('app/session.ts', 'utf8')
    const contract = readFileSync('shared/contract.ts', 'utf8')
    const config = readFileSync('config/config.default.ts', 'utf8')
    expect(contract).toContain("export const API_BASE = '/api/'")
    expect(html).toContain("fetch('/api/v1/auth/login'")
    for (const key of ['vsa-demo.token', 'vsa-demo.workspace']) {
      expect(html).toContain(`'${key}'`)
      expect(session).toContain(`'${key}'`)
    }
    expect(config).toContain("base: '/admin/'")
    expect(html).toContain("const HOME = '/admin/'")
  })

  it.skipIf(!exists('dist/index.html'))('构建产物存在时，页面引用的样式表包含实例根节点的设计令牌', () => {
    const html = 'dist/index.html'
    const built = readFileSync(html, 'utf8')
    const css = /href="(\/admin\/assets\/[^"]+\.css)"/.exec(built)?.[1]
    if (!css) throw new Error('构建出的页面没有引用样式表')
    const text = readFileSync(join('dist', css.replace(/^\/admin\//, '')), 'utf8')
    expect(text).toContain('.vsa-app')
    expect(text).toContain('--vsa-primary')
  })
})

function exists(file: string): boolean {
  try {
    statSync(file)
    return true
  } catch {
    return false
  }
}
