import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { crmApi } from './api.ts'
export default defineConfig({
  plugins: [
    vue(),
    {
      name: 'local-crm-fixture',
      configureServer(server) {
        server.middlewares.use('/crm-api', crmApi())
      },
      configurePreviewServer(server) {
        server.middlewares.use('/crm-api', crmApi())
      },
    },
  ],
})
