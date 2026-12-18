import { defineRoutes } from '@lh199.123/vue-schema-admin/server'

/**
 * 接口一览（technical-design §13.4）。除了登录与健康检查，每条路由都先经过 auth 中间件：
 * 未登录 401，不在请求头指定的工作区 403。
 */
export default defineRoutes({
  'POST /api/v1/auth/login': { handler: 'auth.login', schema: 'authLogin' },
  'GET /api/v1/health': { handler: 'auth.health' },
  'GET /api/v1/session': { handler: 'auth.session', middleware: ['auth'] },
  'POST /api/v1/session/workspace': { handler: 'auth.workspace', schema: 'authWorkspace', middleware: ['auth'] },

  'GET /api/v1/products': { handler: 'product.list', schema: 'productList', middleware: ['auth'] },
  'POST /api/v1/products': { handler: 'product.create', schema: 'productCreate', middleware: ['auth'] },
  'GET /api/v1/products/:id': { handler: 'product.getOne', schema: 'productId', middleware: ['auth'] },
  'PATCH /api/v1/products/:id': { handler: 'product.update', schema: 'productPatch', middleware: ['auth'] },
  'DELETE /api/v1/products/:id': { handler: 'product.remove', schema: 'productRemove', middleware: ['auth'] },
  'POST /api/v1/products/:id/status': { handler: 'product.status', schema: 'productStatus', middleware: ['auth'] },
  'POST /api/v1/products/:id/adjustments': { handler: 'product.adjust', schema: 'productAdjust', middleware: ['auth'] },
  'GET /api/v1/products/:id/ledger': { handler: 'product.ledger', schema: 'productId', middleware: ['auth'] },

  'GET /api/v1/operations/:operation': { handler: 'operation.show', schema: 'operationParams', middleware: ['auth'] },
  'GET /api/v1/stock-alerts': { handler: 'product.alerts', schema: 'stockAlerts', middleware: ['auth'] },
})
