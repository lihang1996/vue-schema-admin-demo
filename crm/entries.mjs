import { build } from 'vite'
// 每个入口使用独立 npm 依赖树，防止从零售仓库借用依赖。
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import pkg from './package.json' with { type: 'json' }
const name = '@lh199.123/vue-schema-admin'
const tar = resolve(pkg.dependencies[name].slice(5))
for (const [entry, fn, deps] of [
  ['', 'compileModel', []],
  ['/server', 'createAdminServer', ['fastify@5.12.9']],
  ['/pages', 'createAdminApp', ['vue@3.5.47', 'vue-router@4.5.1', 'element-plus@2.11.7']],
]) {
  const cwd = mkdtempSync(join(tmpdir(), 'crm-entry-'))
  try {
    const run = (cmd, args) => execFileSync(cmd, args, { cwd, stdio: 'inherit' })
    writeFileSync(join(cwd, 'package.json'), '{"private":true,"type":"module"}')
    run('npm', [
      'install',
      '--strict-peer-deps',
      '--no-audit',
      '--no-fund',
      '--prefer-offline',
      tar,
      ...deps,
      'typescript@5.9.3',
      '@types/node@24.19.5',
    ])
    for (const missing of ['vue', 'vue-router', 'element-plus', 'fastify', 'vite']) {
      if (!deps.some((d) => d.startsWith(missing + '@')) && existsSync(join(cwd, 'node_modules', missing)))
        throw Error('unexpected ' + missing)
    }
    const source =
      'import { ' +
      fn +
      ' } from "' +
      name +
      entry +
      '"; if(typeof ' +
      fn +
      '!=="function") throw Error("entry missing")'
    writeFileSync(join(cwd, 'check.ts'), source)
    run('node', [
      'node_modules/typescript/bin/tsc',
      '--target',
      'es2022',
      '--module',
      'esnext',
      '--moduleResolution',
      'bundler',
      '--strict',
      '--noEmit',
      'check.ts',
    ])
    if (entry === '/pages') {
      // 浏览器入口包含 CSS，必须让浏览器构建器解析；Vite 在外部运行，不加入被测依赖树。
      writeFileSync(join(cwd, 'index.html'), '<script type="module" src="/check.ts"></script>')
      writeFileSync(join(cwd, 'check.ts'), "import '" + name + "/style.css';" + source)
      const result = await build({ root: cwd, configFile: false, logLevel: 'error', build: { write: false } })
      const files = [result].flat().flatMap((r) => r.output)
      if (!files.some((f) => f.fileName.endsWith('.css')) || !files.some((f) => f.type === 'chunk'))
        throw Error('missing JS/CSS')
    } else run('node', ['--input-type=module', '-e', source])
    console.log('N03', entry || 'root', 'PASS')
  } finally {
    rmSync(cwd, { force: true, recursive: true })
  }
}
