#!/usr/bin/env node
/**
 * T7.5 的三条独立消费路径，全部在仓库之外的临时目录里执行：
 *   1. N09 原地升级：先用上一阶段的 tgz 安装并构建，再换成新的候选包，
 *      只执行 npm install，核对已安装内容与锁文件是否完全换成新包、没有旧文件残留，然后重新检查与构建。
 *      覆盖“换了文件名”和“文件名不变只换内容”两种升级写法，起点为 T7.1、T7.4、T7.5 三个历史包。
 *   2. pnpm 安装 Demo：把零售 Demo 复制到临时目录，用 pnpm 安装后检查、类型检查、构建并跑测试。
 *   3. Vite 7：可选依赖声明支持 Vite 7 或 8，用 Vite 7 装一次并检查、构建。
 *
 *   node docs/t7.5-final/upgrade.mjs --tgz <候选包> --out docs/t7.5-final/upgrade
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const argv = process.argv.slice(2)
const option = (name, fallback) => {
  const index = argv.indexOf(name)
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback
}
const demo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const framework = path.resolve(option('--docs', path.join(demo, '..', 'vue-schema-admin', 'docs')), '..')
const out = path.resolve(option('--out', path.join(demo, 'docs', 't7.5-final', 'upgrade')))
const tgz = path.resolve(option('--tgz', ''))
const { writeExamples } = await import(path.join(framework, 'scripts', 'access', 'lib.mjs'))
const PKG = '@lh199.123/vue-schema-admin'
const FRONT = ['vue@3.5.47', 'vue-router@4.6.5', 'element-plus@2.14.9']
const OLD = {
  'T7.5 原候选': path.join(demo, 'docs', 't7.5-final', 'baseline', 'lh199.123-vue-schema-admin-0.1.0-alpha.1-t75.tgz'),
  'T7.1 原包': path.join(demo, 'docs', 't7.1-k07', 'baseline', 'lh199.123-vue-schema-admin-0.1.0-alpha.1.tgz'),
  'T7.4 候选包': path.join(demo, 'docs', 't7.5-final', 'baseline', 'lh199.123-vue-schema-admin-0.1.0-alpha.1-t74.tgz'),
}
mkdirSync(out, { recursive: true })
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const log = []
const results = []
function record(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '通过' : '失败'}  ${name}${detail ? `：${detail}` : ''}`)
}
function run(cwd, command, args, env = {}) {
  const r = spawnSync(command, args, { cwd, encoding: 'utf8', env: { ...process.env, CI: 'true', npm_config_audit: 'false', npm_config_fund: 'false', npm_config_update_notifier: 'false', ...env } })
  const text = `${r.stdout ?? ''}${r.stderr ?? ''}`.replace(/\u001b\[[0-9;]*m/g, '').trim()
  log.push(`\n$ ${command} ${args.join(' ')}\n${cwd}\n${text}\n[exit ${r.status}]`)
  return { code: r.status, out: text }
}
function walk(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() || entry.isSymbolicLink())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
}
/** 已安装的框架包与 tgz 逐文件比对；返回不一致与多出的文件。 */
function compareWithTgz(file, installed) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'vsa-tgz-'))
  try {
    execFileSync('tar', ['-xzf', file, '-C', tmp], { encoding: 'utf8' })
    const unpacked = path.join(tmp, 'package')
    const expected = Object.fromEntries(walk(unpacked).map((f) => [path.relative(unpacked, f), sha256(f)]))
    const actual = Object.fromEntries(walk(installed).map((f) => [path.relative(installed, f), sha256(f)]))
    // pnpm 会在已安装目录下生成 node_modules/.bin 的命令 shim，它们不是包内容。
    for (const key of Object.keys(actual)) if (key.startsWith(`node_modules${path.sep}.bin${path.sep}`)) delete actual[key]
    const differ = Object.keys(expected).filter((f) => expected[f] !== actual[f])
    const extra = Object.keys(actual).filter((f) => !(f in expected))
    return { count: Object.keys(expected).length, differ, extra, newFileHash: expected['dist/index.js'] ?? null }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
const lockEntry = (dir) => {
  const packages = JSON.parse(readFileSync(path.join(dir, 'package-lock.json'), 'utf8')).packages ?? {}
  return Object.entries(packages).find(([key]) => key.endsWith(`node_modules/${PKG}`))?.[1] ?? null
}
const installedDir = (dir) => path.join(dir, 'node_modules', PKG)
const minimal = (dir, spec) => {
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'upgrade-check', private: true, type: 'module', scripts: { check: 'vsa check', build: 'vsa build' }, dependencies: { [PKG]: spec, vue: '3.5.47', 'vue-router': '4.6.5', 'element-plus': '2.14.9' }, devDependencies: { vite: '8.4.3', '@vitejs/plugin-vue': '6.1.1', typescript: '5.9.3' } }, null, 2))
  writeExamples(dir, [
    ['getting-started.md', 'tsconfig.json'],
    ['getting-started.md', 'config/config.default.ts'],
    ['getting-started.md', 'app/main.ts'],
    ['getting-started.md', 'model/supplier/model.ts'],
    ['getting-started.md', 'app/api/supplier.ts'],
    ['backend.md', 'mock-api.mjs'],
  ])
}
const work = mkdtempSync(path.join(os.tmpdir(), 'vsa-upgrade-'))
try {
  console.log(`候选包 ${tgz}\n  SHA-256 ${sha256(tgz)}`)
  // ── 1. N09 原地升级 ─────────────────────────────────────────
  for (const [label, oldFile] of Object.entries(OLD)) {
    if (!existsSync(oldFile)) {
      record(`${label}：文件不存在`, false, oldFile)
      continue
    }
    for (const [how, target] of [
      ['换文件名', `vendor/${path.basename(tgz)}`],
      ['文件名不变只换内容', 'vendor/lh199.123-vue-schema-admin-0.1.0-alpha.1.tgz'],
    ]) {
      const dir = path.join(work, `${label}-${how}`.replaceAll(' ', '-'))
      mkdirSync(path.join(dir, 'vendor'), { recursive: true })
      const oldName = 'vendor/lh199.123-vue-schema-admin-0.1.0-alpha.1.tgz'
      cpSync(oldFile, path.join(dir, oldName))
      minimal(dir, `file:${oldName}`)
      const prefix = `${label} → 候选包（${how}）`
      const install = run(dir, 'npm', ['install', '--no-audit', '--no-fund'])
      record(`${prefix}：用旧包安装`, install.code === 0)
      const before = compareWithTgz(oldFile, installedDir(dir))
      record(`${prefix}：升级前已安装内容与旧包一致`, before.differ.length === 0 && before.extra.length === 0, `${String(before.count)} 个文件`)
      const original = run(dir, 'npx', ['vsa', 'build'])
      record(prefix + '：旧包构建', original.code === 0)
      // 原地升级：只换文件、改清单（或只换内容），不删 node_modules
      if (how === '换文件名') {
        rmSync(path.join(dir, oldName))
        cpSync(tgz, path.join(dir, target))
        const manifest = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))
        manifest.dependencies[PKG] = `file:${target}`
        writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest, null, 2))
      } else {
        cpSync(tgz, path.join(dir, target))
      }
      const upgrade = run(dir, 'npm', ['install', '--no-audit', '--no-fund'])
      record(`${prefix}：npm install`, upgrade.code === 0)
      const integrity = `sha512-${createHash('sha512').update(readFileSync(tgz)).digest('base64')}`
      const after = compareWithTgz(tgz, installedDir(dir))
      const entry = lockEntry(dir)
      const counts = `${String(after.count)} 个文件；不一致 ${String(after.differ.length)}；多出 ${String(after.extra.length)}`
      if (how === '换文件名') {
        record(`${prefix}：已安装内容与候选包逐文件一致，没有旧文件残留`, after.differ.length === 0 && after.extra.length === 0, counts)
        record(`${prefix}：锁文件指向新包且 integrity 更新`, entry !== null && String(entry.resolved).endsWith(path.basename(target)) && entry.integrity === integrity, entry ? `${String(entry.resolved)} ${String(entry.integrity).slice(0, 20)}…` : '没有框架包条目')
      } else {
        // npm 的已知行为：file: 路径与清单都没变时，npm install 认为依赖没有变化，不会重新读取文件；
        // 删掉 node_modules 再 npm install 也会按锁文件里的旧 integrity 从缓存还原旧包。
        record(`${prefix}：只执行 npm install 时仍是旧包（npm 的已知行为）`, after.differ.length > 0 && entry?.integrity !== integrity, `${counts}；锁文件 integrity 未变`)
        // 补救：按路径显式安装会重新读取文件并更新锁文件
        const explicit = run(dir, 'npm', ['install', '--no-audit', '--no-fund', `./${target}`])
        const fixed = compareWithTgz(tgz, installedDir(dir))
        record(`${prefix}：显式 npm install ./${target} 后已安装内容与锁文件都刷新`, explicit.code === 0 && fixed.differ.length === 0 && fixed.extra.length === 0 && lockEntry(dir)?.integrity === integrity, `${String(fixed.count)} 个文件；不一致 ${String(fixed.differ.length)}；多出 ${String(fixed.extra.length)}`)
      }
      const check = run(dir, 'npx', ['vsa', 'check'])
      record(`${prefix}：升级后 vsa check`, check.code === 0, check.out.split('\n').at(-1) ?? '')
      const build = run(dir, 'npx', ['vsa', 'build'])
      record(`${prefix}：升级后 vsa build`, build.code === 0)
      // 反例：旧包不能再冒充新包——摘要必须不同
      record(`${prefix}：新旧包摘要不同`, sha256(oldFile) !== sha256(tgz), `旧 ${sha256(oldFile).slice(0, 12)}… 新 ${sha256(tgz).slice(0, 12)}…`)
    }
  }

  // ── 2. pnpm 安装 Demo ─────────────────────────────────────
  {
    const dir = path.join(work, 'demo-pnpm')
    mkdirSync(dir, { recursive: true })
    execFileSync('rsync', ['-a', '--exclude', '/.git', '--exclude', '/node_modules', '--exclude', '/dist', '--exclude', '/data', '--exclude', '/docs', '--exclude', '/crm', `${demo}/`, `${dir}/`])
    const install = run(dir, 'pnpm', ['install', '--no-frozen-lockfile'])
    record('pnpm 安装 Demo：pnpm install', install.code === 0, install.out.split('\n').at(-1) ?? '')
    const ls = run(dir, 'pnpm', ['ls', '--depth', '0', '--json'])
    const declared = JSON.parse(ls.out.slice(ls.out.indexOf('[')))[0]?.dependencies ?? []
    const names = Object.keys(declared).sort()
    record('pnpm 安装 Demo：依赖树顶层只有清单里的五个包', ls.code === 0 && JSON.stringify(names) === JSON.stringify(['@lh199.123/vue-schema-admin', 'element-plus', 'fastify', 'vue', 'vue-router']), names.join('、'))
    const real = realpathSync(installedDir(dir))
    record('pnpm 安装 Demo：框架包解析到项目内部（不是指向仓库外的软链）', real.startsWith(`${realpathSync(dir)}${path.sep}`), real)
    const compared = compareWithTgz(tgz, real)
    record('pnpm 安装 Demo：已安装内容与候选包逐文件一致', compared.differ.length === 0 && compared.extra.length === 0, `${String(compared.count)} 个文件`)
    for (const [script, ok] of [
      ['pnpm run check', /未发现定义错误/],
      ['pnpm run typecheck', null],
      ['pnpm run build', /构建完成/],
      ['pnpm test', /Tests\s+\d+ passed/],
    ]) {
      const r = run(dir, 'pnpm', script.split(' ').slice(1))
      record(`pnpm 安装 Demo：${script}`, r.code === 0 && (ok ? ok.test(r.out) : true), r.out.split('\n').filter((line) => /资源|构建完成|Tests|Test Files/.test(line)).at(-1) ?? '')
    }
  }

  // ── 3. Vite 7 ─────────────────────────────────────────────
  {
    const dir = path.join(work, 'vite7')
    mkdirSync(dir, { recursive: true })
    cpSync(path.join(framework, 'test', 'consumers', 'retail', '.'), dir, { recursive: true })
    const latest7 = '7.3.8'
    const install = run(dir, 'npm', ['install', '--no-audit', '--no-fund', tgz, ...FRONT])
    const dev = run(dir, 'npm', ['install', '--no-audit', '--no-fund', '-D', `vite@${latest7}`, '@vitejs/plugin-vue@6.1.1', 'typescript@5.9.3'])
    const installedVite = JSON.parse(readFileSync(path.join(dir, 'node_modules', 'vite', 'package.json'), 'utf8')).version
    record(`Vite 7：安装 vite@${latest7}（实际 ${installedVite}）`, install.code === 0 && dev.code === 0)
    const check = run(dir, 'npx', ['vsa', 'check'])
    record('Vite 7：vsa check', check.code === 0, check.out.split('\n').at(-1) ?? '')
    const build = run(dir, 'npx', ['vsa', 'build'])
    record('Vite 7：vsa build', build.code === 0 && existsSync(path.join(dir, 'dist', 'index.html')))
  }
} finally {
  writeFileSync(path.join(out, 'upgrade-report.json'), `${JSON.stringify({ tgz, sha256: sha256(tgz), node: process.version, results }, null, 2)}\n`)
  writeFileSync(path.join(out, 'upgrade.log'), `${log.join('\n')}\n`)
  rmSync(work, { recursive: true, force: true })
}
const failed = results.filter((result) => !result.ok)
console.log(`\n共 ${String(results.length)} 项：通过 ${String(results.length - failed.length)}，失败 ${String(failed.length)}`)
process.exit(failed.length ? 1 : 0)
