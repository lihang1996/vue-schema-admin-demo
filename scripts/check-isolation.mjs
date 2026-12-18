#!/usr/bin/env node
/**
 * 接入约束检查（K07）：本仓库只通过 vendor/ 里的一个 tgz 依赖框架，不引用框架源码。
 * 检查锁文件里框架包的来源与摘要、已安装内容与 tgz 是否逐文件一致、依赖树、node_modules 里的软链、
 * 各公开入口的解析路径，源码、配置、框架包与构建产物里有没有指向框架源码或本机的路径，
 * 前后端代码的依赖方向，以及浏览器产物里有没有混入服务端配置。
 *
 * 用法：npm run check:isolation（先 npm ci；构建后再运行时会一并检查 dist/）
 */
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PKG = '@lh199.123/vue-schema-admin'
/** 框架 package.json 的公开入口；源码只能从这些路径导入，不得深入 dist。 */
const ENTRIES = ['', '/pages', '/server', '/style.css', '/package.json']
/** vsa 命令启动前会从业务项目与框架包目录向上查找这些可选依赖。 */
const PEERS = ['vue', 'vue-router', 'element-plus', 'vite', '@vitejs/plugin-vue']
/** 指向框架源码、其他包形态或本机路径的写法。 */
// link:、workspace:、file: 只认带引号的依赖写法（"workspace:*"、'link:../x'、"file:vendor/x.tgz"），
// 不把 TypeScript 里的 `file: string`、对象里的 `workspace:` 键当成协议声明。
const SOURCE_LINK = /["'](?:(?:link|workspace):|file:(?!vendor\/))|\/Users\/|Vue-Schema-Admin-Workspace\/vue-schema-admin(?!-demo)|(\.\.\/)+vue-schema-admin\//
const LOCAL_PATH = /\/Users\/[^\s'"`]*/g

const root = realpathSync(process.cwd())
const rel = (file) => path.relative(root, file)
const read = (file) => readFileSync(path.join(root, file), 'utf8')
const has = (file) => existsSync(path.join(root, file))
const json = (file) => JSON.parse(read(file))
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const lines = (list) => (list.length ? `\n        ${list.join('\n        ')}` : '')

function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort()
}

/** 找出不限定在实例根节点内的规则：选择器里没有 .vsa / data-vsa，也不是 .el-* 或带 [data-v-…] 的业务组件样式。 */
function globalRules(css) {
  const out = []
  const stack = []
  let buf = ''
  let current = null
  for (const ch of css.replace(/\/\*[\s\S]*?\*\//g, '')) {
    if (ch === '{') {
      const head = buf.trim()
      buf = ''
      // 关键帧与 @font-face 里的内容（含 0%、to 这类步骤选择器）不算全局规则。
      if (head.startsWith('@') || stack.some((open) => open === 'frame' || open.startsWith('@keyframes') || open.startsWith('@font-face'))) {
        stack.push(head.startsWith('@') ? head : 'frame')
        continue
      }
      const loose = head.split(/,(?![^(]*\))/).filter((selector) => !/\.vsa|data-vsa|\.el-|\[data-v-[0-9a-f]+\]/.test(selector.trim()))
      current = loose.length > 0 ? loose.join(', ') : null
      stack.push('rule')
    } else if (ch === '}') {
      if (stack.pop() === 'rule' && current) out.push(current)
      current = null
      buf = ''
    } else {
      buf += ch
    }
  }
  return out
}

/** 把 vendor tgz 解到临时目录，与已安装的框架包逐文件比对摘要。 */
function compareWithTgz(tgz, pkgDir) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), 'vsa-tgz-'))
  try {
    const unpack = spawnSync('tar', ['-xzf', tgz, '-C', tmp], { encoding: 'utf8' })
    if (unpack.status !== 0) return { error: unpack.stderr.trim(), expected: [], differ: [], extra: [] }
    const unpacked = path.join(tmp, 'package')
    const expected = listFiles(unpacked).map((file) => path.relative(unpacked, file))
    const differ = expected.filter((file) => !existsSync(path.join(pkgDir, file)) || sha256(path.join(unpacked, file)) !== sha256(path.join(pkgDir, file)))
    const extra = listFiles(pkgDir).map((file) => path.relative(pkgDir, file)).filter((file) => !expected.includes(file))
    return { error: '', expected, differ, extra }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}

/** 在 cwd 下用 Node 的 ESM 解析规则（与 Vite、vsa 一致）解析一个说明符，返回真实路径；解析不了返回空字符串。 */
function resolveFrom(cwd, specifier) {
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', `console.log(import.meta.resolve(${JSON.stringify(specifier)}))`], { cwd, encoding: 'utf8' })
  if (result.status !== 0) return ''
  try {
    return realpathSync(fileURLToPath(result.stdout.trim()))
  } catch {
    return ''
  }
}

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok })
  console.log(`${ok ? '通过' : '失败'}  ${name}${ok ? '' : lines(String(detail).split('\n'))}`)
}

// 1. 清单与锁文件
const manifest = json('package.json')
check('仓库里有 package-lock.json', has('package-lock.json'), '先运行 npm install 生成锁文件并提交')
const packages = Object.entries(has('package-lock.json') ? json('package-lock.json').packages : {})
const nameOf = (key) => /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)$/.exec(key)?.[1] ?? null
const count = (name) => packages.filter(([key]) => nameOf(key) === name).length

const framework = packages.filter(([key]) => nameOf(key) === PKG)
const frameworkEntry = framework[0]?.[1] ?? {}
const spec = manifest.dependencies?.[PKG] ?? manifest.devDependencies?.[PKG]
const vendor = /^file:(vendor\/[^/]+\.tgz)$/.exec(frameworkEntry.resolved ?? '')?.[1] ?? null
check(
  '锁文件里只有一个框架包，清单与锁文件都指向 vendor/ 里的同一个 tgz',
  framework.length === 1 && vendor !== null && spec === frameworkEntry.resolved,
  `清单：${spec}\n锁文件：${framework.map(([key, entry]) => `${key} → ${entry.resolved}`).join('；') || '没有框架包'}`,
)

const tgzFile = vendor ? path.join(root, vendor) : null
const tgz = tgzFile && existsSync(tgzFile) ? readFileSync(tgzFile) : null
const sha512 = tgz ? createHash('sha512').update(tgz).digest('base64') : ''
const digest = tgz ? createHash('sha256').update(tgz).digest('hex') : ''
check('tgz 的 SHA-512 与锁文件 integrity 一致', tgz !== null && frameworkEntry.integrity === `sha512-${sha512}`, `tgz：sha512-${sha512}\n锁文件：${frameworkEntry.integrity}`)
if (tgz) console.log(`        ${vendor}  ${tgz.length} 字节  SHA-256 ${digest}`)

// 2. 已安装内容
const pkgDir = path.join(root, 'node_modules', PKG)
const installed = existsSync(pkgDir)
const pkgLink = installed && lstatSync(pkgDir).isSymbolicLink()
const pkgReal = installed ? realpathSync(pkgDir) : ''
check('框架包是 node_modules 里的真实目录，不经过软链，也不在仓库外', installed && !pkgLink && pkgReal.startsWith(root + path.sep), installed ? `软链：${pkgLink}  实际路径：${pkgReal}` : '尚未安装：先运行 npm ci')
const compared = installed && tgz ? compareWithTgz(tgzFile, pkgReal) : null
check(
  '已安装的框架包与 vendor tgz 逐文件一致',
  compared !== null && compared.error === '' && compared.differ.length === 0 && compared.extra.length === 0,
  compared ? `${compared.error}\n共 ${compared.expected.length} 个文件；不一致：${compared.differ.join('、') || '无'}；多出：${compared.extra.join('、') || '无'}` : '未比较',
)

// 3. 依赖树
const UI = ['vue', 'vue-router', 'element-plus']
check('依赖树里 vue、vue-router、element-plus 各一份', UI.every((name) => count(name) === 1), UI.map((name) => `${name} ×${count(name)}`).join('，'))
const wantsFastify = Boolean(manifest.dependencies?.fastify || manifest.devDependencies?.fastify)
check('依赖树里的 fastify 与清单一致（只在接入接口服务时安装）', count('fastify') === (wantsFastify ? 1 : 0), `fastify ×${count('fastify')}，清单${wantsFastify ? '已' : '未'}声明`)

// 4. 软链
const links = []
const walkLinks = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name)
    if (entry.isSymbolicLink()) links.push(file)
    else if (entry.isDirectory()) walkLinks(file)
  }
}
const modules = path.join(root, 'node_modules')
if (existsSync(modules)) walkLinks(modules)
const outside = links.flatMap((link) => {
  const target = readlinkSync(link)
  const real = existsSync(link) ? realpathSync(link) : ''
  return path.isAbsolute(target) || real === '' || !real.startsWith(root + path.sep) ? [`${rel(link)} → ${target}`] : []
})
check('node_modules 里的软链都是仓库内的相对链接', outside.length === 0, `共 ${links.length} 个软链，越界 ${outside.length} 个${lines(outside)}`)

// 5. 解析路径
const resolveAll = (cwd, specifiers) => specifiers.map((specifier) => ({ specifier, file: resolveFrom(cwd, specifier) }))
const entryPaths = installed ? resolveAll(root, ENTRIES.map((suffix) => PKG + suffix)) : []
check(
  '公开入口与样式从项目根目录都解析到已安装的框架包',
  entryPaths.length === ENTRIES.length && entryPaths.every((entry) => entry.file.startsWith(pkgReal + path.sep)),
  entryPaths.map((entry) => `${entry.specifier.replace(PKG, '') || '（根入口）'} → ${entry.file || '无法解析'}`).join('\n'),
)
const peerPaths = installed ? resolveAll(pkgDir, PEERS) : []
check('vsa 从框架包目录向上能找到 vue、vue-router、element-plus、vite 与 Vue 插件', peerPaths.length === PEERS.length && peerPaths.every((peer) => peer.file.startsWith(root + path.sep)), peerPaths.map((peer) => `${peer.specifier} → ${peer.file || '无法解析'}`).join('\n'))

// 6. 源码与配置
const tsconfigs = readdirSync(root).filter((file) => /^tsconfig.*\.json$/.test(file))
const sources = ['serve.ts', ...['app', 'model', 'config', 'server', 'shared', 'scripts'].flatMap((dir) => (has(dir) ? listFiles(path.join(root, dir)) : []))]
  .map(rel)
  .filter((file) => /\.(?:ts|vue|mjs)$/.test(file))
const CHECKER = 'scripts/check-isolation.mjs'
const texts = Object.fromEntries(['package.json', 'package-lock.json', ...tsconfigs, ...sources].filter((file) => has(file) && file !== CHECKER).map((file) => [file, read(file)]))
const linked = Object.entries(texts).filter(([, text]) => SOURCE_LINK.test(text)).map(([file]) => file)
check('清单、锁文件、tsconfig 与源码里没有 link:、workspace:、绝对路径或指向框架源码的写法', linked.length === 0, linked.join('\n'))
const deep = sources.flatMap((file) =>
  [...read(file).matchAll(/(?:from|import)\s*['"]@lh199\.123\/vue-schema-admin([^'"]*)['"]/g)]
    .map((match) => `${file} → ${match[1] || '（根入口）'}`)
    .filter((line) => !ENTRIES.some((suffix) => line.endsWith(`→ ${suffix || '（根入口）'}`))),
)
check('源码只从公开入口导入框架，不深入包内部', deep.length === 0, deep.join('\n'))

// 前后端边界（coding-standards §5）：浏览器侧代码与服务端代码放在同一个 app/ 下，靠这里的检查守住方向。
const BROWSER_ONLY = /^app\/(?:main|create-app|session|api\/|panels\/|lib\/|pages\/)/
// 路径已去掉 .ts 扩展名；config/config.default 两端都读，其余 config.<env> 只在服务端。
const SERVER_ONLY = /^(?:serve|server\/|scripts\/|app\/(?:controller|service|middleware|router|router-schema|extend)\/|config\/config\.(?!default$))/
const importsOf = (file) => [...read(file).matchAll(/(?:from|import)\s*['"]([^'"]+)['"]/g)].map((match) => match[1])
/** 相对导入换算成仓库内的路径；去掉 .ts 扩展名，便于和目录前缀比较。 */
const targetOf = (file, spec) => path.posix.normalize(path.posix.join(path.posix.dirname(file), spec)).replace(/\.ts$/, '')
const crossBoundary = (file, spec) =>
  BROWSER_ONLY.test(file)
    ? spec.startsWith('@lh199.123/vue-schema-admin/server') || spec === 'fastify' || spec.startsWith('fastify/') || spec.startsWith('node:') || SERVER_ONLY.test(targetOf(file, spec))
    : spec.startsWith('@lh199.123/vue-schema-admin/pages') || spec === '@lh199.123/vue-schema-admin/style.css' || ['vue', 'vue-router', 'element-plus'].includes(spec) || BROWSER_ONLY.test(targetOf(file, spec))
const boundary = sources.filter((file) => BROWSER_ONLY.test(file) || SERVER_ONLY.test(file)).flatMap((file) => importsOf(file).filter((spec) => crossBoundary(file, spec)).map((spec) => `${file} → ${spec}`))
check('浏览器侧代码不引入服务端入口、Fastify、Node 模块或服务端文件；服务端代码不引入页面入口、样式或浏览器侧文件', boundary.length === 0, boundary.join('\n'))

const aliases = tsconfigs.filter((file) => /"\s*(paths|baseUrl)\s*"\s*:/.test(read(file))).map((file) => `${file} 配置了 paths 或 baseUrl`)
const viteConfigs = readdirSync(root).filter((file) => /^vite\.config\./.test(file))
check('没有路径别名，也没有 vite.config.*（vsa 使用框架生成的配置）', aliases.length === 0 && viteConfigs.length === 0, [...aliases, ...viteConfigs].join('\n'))

// 7. 框架包与构建产物
const localPaths = (dir) =>
  listFiles(dir)
    .filter((file) => /\.(?:[cm]?js|ts|vue|css|json|html|tpl|svg)$/.test(file))
    .flatMap((file) => [...readFileSync(file, 'utf8').matchAll(LOCAL_PATH)].map((match) => `${rel(file)}：${match[0]}`))
const scanned = [...(installed ? localPaths(pkgReal) : []), ...(has('dist') ? localPaths(path.join(root, 'dist')) : [])]
check('框架包与构建产物里没有本机绝对路径（没有把源码路径带进来）', scanned.length === 0, scanned.slice(0, 10).join('\n'))

if (has('dist')) {
  const dist = path.join(root, 'dist')
  const html = read('dist/index.html')
  const built = listFiles(dist).map((file) => path.basename(file))
  const assets = [...html.matchAll(/(?:href|src)="(\/[^"]+)"/g)].map((match) => match[1])
  const missing = assets.filter((asset) => !built.includes(path.basename(asset)))
  const css = assets.filter((asset) => asset.endsWith('.css'))
  const cssFile = css.length === 1 ? listFiles(dist).find((file) => path.basename(file) === path.basename(css[0])) : null
  const cssText = cssFile ? readFileSync(cssFile, 'utf8') : ''
  const loose = cssFile ? globalRules(cssText) : []
  check(
    '构建页面引用的脚本与样式都在 dist/ 里，样式挂在 .vsa-app 上并带设计令牌，没有全局规则',
    assets.length >= 2 && missing.length === 0 && css.length === 1 && loose.length === 0 && /\.vsa-app\b/.test(cssText) && cssText.includes('--vsa-primary'),
    `引用：${assets.join('、') || '无'}；缺失：${missing.join('、') || '无'}；全局规则：${loose.join(' | ') || '无'}`,
  )

  // 入口漏掉样式导入、或服务端配置被打进浏览器包，都会在这里被发现。
  const SERVER_ONLY_MARKS = {
    令牌密钥配置: /authSecret|VSA_AUTH_SECRET/,
    故障注入开关: /VSA_DEMO_FAULTS/,
    口令摘要: /DEMO_PASSWORD_HASH|2a97516c354b6884/,
    签名与比较: /createHmac|timingSafeEqual/,
    环境配置文件: /config\.local(?!e)/,
  }
  const bundle = listFiles(dist)
    .filter((file) => /\.(?:js|html)$/.test(file))
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n')
  const leaked = Object.entries(SERVER_ONLY_MARKS).filter(([, pattern]) => pattern.test(bundle)).map(([name]) => name)
  check('浏览器产物里没有服务端配置、口令摘要或签名代码', leaked.length === 0, `出现：${leaked.join('、')}`)
}

const failed = results.filter((result) => !result.ok)
console.log(`\n接入约束检查：${results.length} 项，${failed.length ? `${failed.length} 项未通过` : '全部通过'}`)
process.exit(failed.length ? 1 : 0)
