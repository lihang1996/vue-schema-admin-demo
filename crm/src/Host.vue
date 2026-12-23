<script setup lang="ts">
import { defineAsyncComponent, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { account, logout, teams, request, member, type Account } from './host'
import type { Customer } from './model'
const Embedded = defineAsyncComponent(() => import('./Embedded.vue'))
const Directory = defineAsyncComponent(() => import('./Directory.vue'))
const router = useRouter()
const route = useRoute()
const customers = ref<{ confirmLeave(): boolean | Promise<boolean> }>()
async function switchAccount() {
  if (!customers.value || await customers.value.confirmLeave()) logout()
}
const approval = ref<Customer>()
const busy = ref(false)
const error = ref('')
async function login(role: Account['role']) {
  busy.value = true
  try {
    const res = await fetch('/crm-api/session?role=' + role, { method: 'POST' })
    if (!res.ok) throw Error()
    await router.replace('/')
    account.value = await res.json()
    error.value = ''
  } catch {
    error.value = '登录失败，请重试'
  } finally {
    busy.value = false
  }
}
watch([account, () => route.path], async ([user, path], _, cleanup) => {
  approval.value = undefined
  error.value = ''
  if (!user || !path.startsWith('/approval/')) return
  const controller = new AbortController()
  cleanup(() => controller.abort())
  try {
    const row = await request<Customer>(user, 'customers/' + encodeURIComponent(String(route.params.id)), {
      signal: controller.signal,
    })
    if (!controller.signal.aborted) approval.value = row
  } catch {
    if (!controller.signal.aborted) error.value = '无法读取审批信息'
  }
})
async function checkSession() {
  const user = account.value
  if (!user) return
  try {
    await request(user, 'session')
    if (user === account.value) error.value = '会话有效'
  } catch {
    if (user === account.value) error.value = '会话检查失败'
  }
}
function transfer(id: string) {
  void router.push('/approval/' + encodeURIComponent(id))
}
</script>
<template>
  <div v-if="!account" class="login">
    <span>青屿 / CRM</span>
    <h1>选择演示身份</h1>
    <p>本地模拟单点登录 · 仅使用虚构客户</p>
    <button :disabled="busy" @click="login('sales')">华东销售</button>
    <button :disabled="busy" @click="login('guest')">华南外包（只读）</button>{{ error }}
  </div>
  <div v-else class="shell" :key="account.key">
    <header class="top">
      <strong>青屿 CRM</strong>
      <span>{{ account.role === 'sales' ? '华东销售' : '华南外包' }}</span>
      <span v-if="error" role="status">{{ error }}</span>
      <button @click="checkSession">检查会话</button>
      <button @click="switchAccount">切换账号</button>
    </header>
    <aside class="nav">
      <RouterLink to="/">工作台</RouterLink><RouterLink to="/customers">客户管理</RouterLink
      ><RouterLink to="/directory">客户名册</RouterLink>
      <h3>组织架构</h3>
      <details open v-for="team in teams" :key="team.name">
        <summary>{{ team.name }}</summary>
        <p v-for="person in team.people" :key="person.id">{{ person.name }}</p>
      </details>
    </aside>
    <main class="content">
      <Embedded ref="customers" v-if="route.path === '/customers'" @approval="transfer" />
      <Directory v-else-if="route.path === '/directory'" />
      <section v-else-if="route.path.startsWith('/approval/')" class="card">
        <h1>客户转移审批</h1>
        <p v-if="approval">{{ approval.name }} · {{ approval.customerNo }}</p>
        <p v-if="approval?.pending">{{ member(approval.owner) }} → {{ member(approval.pending) }} · 待审批</p>
        <p v-else>{{ error || '暂无待审批记录' }}</p>
        <button @click="router.back()">返回客户列表</button>
      </section>
      <section v-else class="card">
        <span>工作台 / 客户协作</span>
        <h1>客户跟进</h1>
        <p>查看客户名册，或进入客户管理申请转移负责人。</p>
        <button @click="router.push('/customers')">进入客户管理 →</button>
      </section>
    </main>
  </div>
</template>
<style>
body {
  margin: 0;
  color-scheme: light;
  --crm-bg: #f2f6f5;
  --crm-surface: #fff;
  --crm-text: #193836;
  --crm-muted: #47665f;
  --crm-border: #d5e4e0;
  --crm-selected: #dbf1eb;
  --crm-primary: #006b60;
  --crm-hover: #074a42;
  --crm-contrast: #fff;
  background: var(--crm-bg);
  color: var(--crm-text);
  font:
    15px system-ui,
    sans-serif;
}
@media (prefers-color-scheme: dark) {
  body {
    color-scheme: dark;
    --crm-bg: #101d1b;
    --crm-surface: #192a27;
    --crm-text: #e5f3ef;
    --crm-muted: #afc8c1;
    --crm-border: #405854;
    --crm-selected: #19463f;
    --crm-primary: #74dcca;
    --crm-hover: #94ebdd;
    --crm-contrast: #092c28;
  }
}
.shell {
  display: grid;
  grid-template-columns: 190px minmax(0, 1fr);
  grid-template-rows: 64px 1fr;
  min-height: 100vh;
}
.top {
  display: flex;
  align-items: center;
  gap: 24px;
  background: #103d38;
  color: white;
  grid-column: 1/-1;
  padding: 0 24px;
}
.top strong {
  font-size: 20px;
  margin-right: auto;
}
.nav {
  background: var(--crm-surface);
  padding: 24px 14px;
  color: var(--crm-text);
}
.nav a {
  display: block;
  color: inherit;
  padding: 12px;
  text-decoration: none;
  border-radius: 7px;
}
.nav a.router-link-active {
  background: var(--crm-selected);
  font-weight: 600;
}
.nav h3 {
  font-size: 13px;
  margin: 34px 12px 16px;
  color: var(--crm-muted);
}
.nav details {
  margin: 14px;
  cursor: pointer;
}
.nav details p {
  margin: 10px 20px;
}
.card,
.login,
.directory {
  margin: 32px;
  background: var(--crm-surface);
  border: 1px solid var(--crm-border);
  padding: 32px;
  border-radius: 12px;
}
.login {
  max-width: 380px;
  margin: 18vh auto;
}
.top button,
.login button,
.card button {
  border: 0;
  border-radius: 6px;
  padding: 10px 16px;
  color: var(--crm-contrast);
  background: var(--crm-primary);
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  min-height: 40px;
  white-space: nowrap;
  cursor: pointer;
}
.login button {
  margin: 4px 8px 4px 0;
}
:is(.top, .login, .card) button:enabled:hover {
  background: var(--crm-hover);
}
:is(.top, .login, .card, .nav) :focus-visible {
  outline: 2px solid var(--crm-primary);
  outline-offset: 3px;
}
.top :focus-visible {
  outline-color: white;
}
.login button:disabled {
  opacity: .65;
  cursor: progress;
}
.directory {
  overflow: auto;
}
.directory table {
  min-width: 680px;
  border-collapse: collapse;
  width: 100%;
  text-align: left;
}
.directory :is(td, th) {
  border-bottom: 1px solid var(--crm-border);
  padding: 12px;
}
.content {
  min-width: 0;
}
@media (max-width: 960px) {
  .shell {
    display: block;
  }
  .top {
    min-height: 60px;
    padding: 8px 12px;
    flex-wrap: wrap;
    gap: 8px;
  }
  .top strong {
    font-size: 18px;
  }
  .top [role="status"] {
    order: 1;
    width: 100%;
  }
  .top button, .login button, .card button {
    min-height: 44px;
    padding: 0 10px;
  }
  .login {
    padding: 20px;
    width: min(380px, calc(100% - 32px));
    box-sizing: border-box;
  }
  .nav {
    display: flex;
    flex-wrap: wrap;
    padding: 4px;
  }
  .nav :is(h3, details) {
    display: none;
  }
  .directory,
  .card {
    margin: 8px;
    padding: 14px;
  }
}
@media (max-width: 399px) {
  .top {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }
  .top span {
    text-align: right;
  }
  .top [role="status"] {
    grid-column: 1 / -1;
  }
}
</style>
