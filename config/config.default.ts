import { defineConfig } from '@lh199.123/vue-schema-admin'
import { API_BASE } from '../shared/contract.ts'

export default defineConfig({
  title: '零售后台 · Vue Schema Admin Demo',
  // 页面部署在 /admin/ 下，接口放在 /api/ 前缀下；开发与预览时用 `vsa dev --api <接口地址>` 转发。
  base: '/admin/',
  apiBase: API_BASE,
})
