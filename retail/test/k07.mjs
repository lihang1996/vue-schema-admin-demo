// K07 独立安装：把仓库（不含 node_modules、dist、data）复制到与框架源码无关的临时目录，
// 按锁文件安装，检查只依赖一个 tgz、无旧包、无源码别名、无跨仓库链接与软链，样式能加载，构建与类型检查通过。
// 用法：pnpm test:k07 [--report 输出文件] [--keep]
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, lstatSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const source = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const work = realpathSync(mkdtempSync(path.join(tmpdir(), 'retail-k07-')))
const SKIP = new Set(['node_modules', 'dist', 'data', '.env'])
const checks = []
const check = (label, ok, detail = '') => {
  checks.push({ label, ok: Boolean(ok), detail })
  console.log(`${ok ? '✓' : '✗'} ${label}${detail ? `：${detail}` : ''}`)
}
const run = (cmd, args) => execFileSync(cmd, args, { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1' } })

try {
  cpSync(source, work, { recursive: true, filter: (from) => !SKIP.has(path.basename(from)) || path.dirname(from) !== source })
  const manifest = JSON.parse(readFileSync(path.join(work, 'package.json'), 'utf8'))
  const lock = readFileSync(path.join(work, 'pnpm-lock.yaml'), 'utf8')
  const vendor = readdirSync(path.join(work, 'vendor')).filter((f) => f.endsWith('.tgz'))

  // ── 清单与锁文件 ──
  const spec = manifest.dependencies['@lh199.123/vue-schema-admin']
  check('vendor/ 下只有一个框架 tgz', vendor.length === 1, vendor.join('、'))
  check('依赖写法是 file:vendor/<tgz>', spec === `file:vendor/${vendor[0]}`, spec)
  const specs = Object.values({ ...manifest.dependencies, ...manifest.devDependencies })
  check('没有源码别名、工作区或链接依赖', specs.every((s) => !/^(link:|workspace:|portal:)/.test(s) && !s.includes('..') && !path.isAbsolute(s.replace(/^file:/, ''))), specs.join(' '))
  check('锁文件没有 link:、workspace: 或指向仓库外的路径', !/\b(link:|workspace:)|file:\.\.|file:\//.test(lock))
  const versions = [...lock.matchAll(/'@lh199\.123\/vue-schema-admin@([^'(]+)/g)].map((m) => m[1])
  check('锁文件里框架只有这一个来源（无旧包）', new Set(versions).size === 1 && versions[0] === `file:vendor/${vendor[0]}`, [...new Set(versions)].join('、'))
  const integrity = /'@lh199\.123\/vue-schema-admin@file:[^']+':\s*\n\s*resolution: \{integrity: (sha512-[^,]+),/.exec(lock)?.[1]
  const actual = `sha512-${createHash('sha512').update(readFileSync(path.join(work, 'vendor', vendor[0]))).digest('base64')}`
  check('锁文件记录的完整性与 tgz 一致', integrity === actual, integrity?.slice(0, 24))

  // ── 安装 ──
  run('pnpm', ['install', '--frozen-lockfile'])
  const installed = path.join(work, 'node_modules', '@lh199.123', 'vue-schema-admin')
  const real = realpathSync(installed)
  const pkg = JSON.parse(readFileSync(path.join(real, 'package.json'), 'utf8'))
  check('按锁文件安装成功', existsSync(installed))
  check('装上的框架在本项目内（不是指向源码的软链）', real.startsWith(work), path.relative(work, real))
  check('装上的版本与 tgz 一致', vendor[0].includes(pkg.version), pkg.version)
  check('包里只有构建产物，没有源码目录', ['core', 'app', 'server', 'build', 'src'].every((d) => !existsSync(path.join(real, d))), readdirSync(real).join('、'))
  const outside = []
  const walk = (dir, depth) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name)
      const stat = lstatSync(full)
      if (stat.isSymbolicLink()) {
        const target = path.resolve(dir, readlinkSync(full))
        if (!target.startsWith(work)) outside.push(`${path.relative(work, full)} → ${target}`)
      } else if (stat.isDirectory() && depth > 0) walk(full, depth - 1)
    }
  }
  walk(path.join(work, 'node_modules'), 4)
  check('node_modules 里没有指向项目外的软链', outside.length === 0, outside.slice(0, 3).join('；'))

  // ── 检查、类型、构建、样式 ──
  run('pnpm', ['check'])
  check('vsa check 通过', true)
  run('pnpm', ['typecheck'])
  check('类型检查通过（vue-tsc）', true)
  run('pnpm', ['build'])
  const html = readFileSync(path.join(work, 'dist', 'index.html'), 'utf8')
  const css = [...html.matchAll(/href="([^"]+\.css)"/g)].map((m) => m[1])
  const cssText = css.map((href) => readFileSync(path.join(work, 'dist', href.replace(/^\/admin\//, '')), 'utf8')).join('')
  check('构建产物引用了样式', css.length > 0, css.join('、'))
  check('样式包含框架设计变量与组件样式', cssText.includes('--vsa-surface') && cssText.includes('.vsa-btn'))
  check('登录页随构建产物发布', existsSync(path.join(work, 'dist', 'login.html')))
  const js = readdirSync(path.join(work, 'dist', 'assets')).filter((f) => f.endsWith('.js')).map((f) => readFileSync(path.join(work, 'dist', 'assets', f), 'utf8')).join('')
  check('前端包里没有服务端代码与数据', !/createAdminServer|scryptSync|passwordHash/.test(js))
} catch (error) {
  check('执行', false, String(error?.stderr || error?.stack || error).slice(0, 2000))
} finally {
  if (!process.argv.includes('--keep')) rmSync(work, { recursive: true, force: true })
}

const failed = checks.filter((c) => !c.ok).length
const report = { case: 'K07', at: new Date().toISOString(), node: process.version, work: process.argv.includes('--keep') ? work : '(已删除)', checks, passed: checks.length - failed, failed }
const at = process.argv.indexOf('--report')
if (at > 0 && process.argv[at + 1]) writeFileSync(process.argv[at + 1], `${JSON.stringify(report, null, 1)}\n`)
console.log(`\nK07：${String(checks.length - failed)}/${String(checks.length)} 项通过`)
process.exitCode = failed === 0 ? 0 : 1
