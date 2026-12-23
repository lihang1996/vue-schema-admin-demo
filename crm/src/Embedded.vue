<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  createAdminApp,
  RequestError,
  type DataProvider,
  type RequestErrorKind,
  type AdminApp,
} from '@lh199.123/vue-schema-admin/pages'
import '@lh199.123/vue-schema-admin/style.css'
import { customer, type Customer } from './model'
import { account, request, Problem } from './host'
import Owner from './Owner.vue'
const target = ref<HTMLElement>()
const user = account.value!
const editable = user.role === 'sales'
const emit = defineEmits<{ approval: [id: string] }>()
let app: AdminApp | undefined
async function call<T>(path: string, init: RequestInit) {
  try {
    return await request<T>(user, path, init)
  } catch (e) {
    if (!(e instanceof Problem)) throw e
    const kinds: Record<number, RequestErrorKind> = {
      401: 'unauthorized',
      403: 'forbidden',
      404: 'not-found',
      409: 'conflict',
      422: 'validation',
    }
    const kind = kinds[e.status] ?? 'server'
    throw new RequestError({ kind, status: e.status, message: e.message, requestId: crypto.randomUUID() })
  }
}
const provider: DataProvider<Customer> = {
  async list({ page, pageSize, filters }, { signal }) {
    const name = String(filters.find((f) => f.field === 'name')?.value ?? '')
    const params = new URLSearchParams({
      offset: String((page - 1) * pageSize),
      limit: String(pageSize),
      name,
    })
    const { payload } = await call<{ payload: { items: Customer[]; count: number } }>('customers?' + params, {
      signal,
    })
    return { rows: payload.items, total: payload.count }
  },
  async getOne(id, { signal }) {
    const record = await call<Customer>('customers/' + encodeURIComponent(id), { signal })
    return { record, version: String(record.version) }
  },
  ...(editable
    ? {
        async update(id, patch, { version }) {
          await call('customers/' + encodeURIComponent(id), {
            method: 'PATCH',
            body: JSON.stringify({ owner: patch.owner, version }),
          })
          // 先让框架消费成功回执并关闭抽屉，再通知宿主导航。
          setTimeout(() => {
            if (account.value === user && app) emit('approval', id)
          }, 0)
        },
      }
    : {}),
}
onMounted(() => {
  app = createAdminApp({
    config: { title: '青屿 CRM' },
    urlKey: 'customers',
    models: { '/model/customer/model.ts': { default: customer } },
    providers: { '/app/api/customer.ts': { default: provider } },
    controls: { 'org-person': Owner },
    session: {
      async load() {
        return { user: { id: user.role, name: user.role }, abilities: editable ? ['customer.transfer'] : [] }
      },
    },
  })
  app.mount(target.value!)
})
// 宿主真正卸载前先询问，取消后仍保留原组件与草稿。
const hostRouter = useRouter()
const confirmLeave = () => app?.session?.confirmLeave() ?? true
const stopGuard = hostRouter.beforeEach((to, from) => to.path === from.path || confirmLeave())
defineExpose({ confirmLeave })
onBeforeUnmount(() => {
  stopGuard()
  app?.dispose()
  app = undefined
})
</script>
<template><div ref="target" class="embedded"></div></template>
<style>
.embedded {
  padding: 18px 24px;
}
.embedded .vsa-app {
  --vsa-primary: var(--crm-primary);
  --vsa-primary-hover: var(--crm-hover);
  --vsa-primary-subtle: var(--crm-selected);
  --vsa-on-primary: var(--crm-contrast);
  --vsa-link: var(--crm-primary);
  --vsa-bg: var(--crm-bg);
  --vsa-surface: var(--crm-surface);
  --vsa-text: var(--crm-text);
  --vsa-text-2: var(--crm-muted);
  --vsa-border: var(--crm-border);
  --vsa-divider: var(--crm-border);
  --vsa-row-selected: var(--crm-selected);
  --vsa-sunken: color-mix(in srgb, var(--crm-bg) 65%, var(--crm-border));
}
@media (max-width: 960px) {
  .embedded {
    padding: 16px;
  }
}
</style>
