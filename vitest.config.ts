import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vitest/config'

// 只用于 vitest；vsa 不读取本文件（框架自己生成 Vite 配置）。
export default defineConfig({
  plugins: [vue()],
  test: {
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // 框架包与 Element Plus 都会导入 CSS：交给 Vite 处理，而不是让 Node 直接加载（Node 不认识 .css）。
    server: { deps: { inline: ['@lh199.123/vue-schema-admin', 'element-plus'] } },
  },
})
