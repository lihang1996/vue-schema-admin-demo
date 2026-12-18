import { defineConfig } from '@lh199.123/vue-schema-admin'

// 这个文件会被打进浏览器包：只写前端配置，服务端端口、数据文件等写在 config.<环境>.ts。
export default defineConfig({
  title: '零售后台',
  base: '/admin/',
  apiBase: '/api/v1/',
  requestTimeout: 10000,
})
