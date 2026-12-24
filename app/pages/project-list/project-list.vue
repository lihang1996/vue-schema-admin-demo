<!-- 选择店铺 -->
<template>
  <header-container :title="systemName">
    <template #main-content>
      <main v-loading="loading" class="shop-page">
        <h1>选择店铺</h1>
        <div class="shops">
          <button v-for="shop in shops" :key="shop.key" type="button" class="shop" @click="enter(shop)">
            <span class="name">{{ shop.name }}</span>
            <span class="desc">{{ shop.desc }}</span>
            <dl v-if="summary[shop.key]">
              <div><dt>昨日成交额</dt><dd>{{ money(summary[shop.key].amount) }}</dd></div>
              <div><dt>昨日订单</dt><dd>{{ summary[shop.key].count }}</dd></div>
              <div><dt>待发货</dt><dd>{{ summary[shop.key].paid }}</dd></div>
              <div><dt>库存预警</dt><dd>{{ summary[shop.key].short }}</dd></div>
            </dl>
          </button>
        </div>
      </main>
    </template>
  </header-container>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import HeaderContainer from '$elpisHeaderContainer'
import $curl from '$elpisCurl'
import { money } from '../dashboard/order-status.js'

const systemName = window.options?.name
const loading = ref(false)
const shops = ref([])
// 每家店的简况
const summary = ref({})

// 同时取店铺列表和简况
onMounted(async () => {
  loading.value = true
  const [models, yesterday] = await Promise.all([
    $curl({ method: 'get', url: '/api/project/model_list', errorMessage: '店铺列表加载失败' }).catch(() => null),
    $curl({ method: 'get', url: '/api/shop/summary', errorMessage: '店铺数据加载失败' }).catch(() => null),
  ])
  loading.value = false
  shops.value = (models?.data ?? []).flatMap((item) => Object.values(item.project))
  summary.value = yesterday?.data ?? {}
})

// 进入店铺
const enter = (shop) => { window.location.href = `/view/dashboard${shop.homePage}` }
</script>

<style lang="less" scoped>
.shop-page {
  max-width: 1080px;
  margin: 0 auto;
  padding: 40px 24px;

  h1 {
    margin: 0 0 20px;
    font-size: 20px;
    font-weight: 600;
  }
}

.shops {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.shop {
  display: block;
  padding: 20px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-radius);
  background: var(--app-bg-surface);
  font: inherit;
  color: var(--el-text-color-primary);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s;

  &:hover {
    border-color: var(--app-accent);
  }

  .name {
    display: block;
    font-size: 16px;
    font-weight: 600;
  }

  .desc {
    display: block;
    margin-top: 6px;
    font-size: 13px;
    color: var(--app-text-muted);
  }

  dl {
    display: grid;
    grid-template-columns: 1.4fr 1fr;
    gap: 14px 12px;
    margin: 18px 0 0;
    padding-top: 16px;
    border-top: 1px solid var(--app-border);
  }

  dt {
    font-size: 12px;
    color: var(--app-text-muted);
  }

  dd {
    margin: 4px 0 0;
    font-size: 18px;
    font-weight: 600;
  }
}
</style>
