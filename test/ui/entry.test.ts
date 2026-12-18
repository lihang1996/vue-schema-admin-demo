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

  it('构建产物存在时，页面引用的样式表包含实例根节点的设计令牌', () => {
    const html = 'dist/index.html'
    if (!exists(html)) return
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
