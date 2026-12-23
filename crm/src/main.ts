import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import Host from './Host.vue'
const routes = ['/', '/customers', '/directory', '/approval/:id'].map((path) => ({
  path,
  component: { render: () => null },
}))
createApp(Host)
  .use(createRouter({ history: createWebHashHistory(), routes }))
  .mount('#crm')
