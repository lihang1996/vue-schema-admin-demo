// 业务自己的页面，在模型里用 moduleType: 'custom' 和 customConfig.path 指过来
export default ({ routes }) => {
  routes.push({
    path: '/view/dashboard/overview',
    component: () => import('./overview/overview.vue'),
  })
}
