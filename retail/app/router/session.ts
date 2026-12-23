import { defineRoutes } from '@lh199.123/vue-schema-admin/server'

export default defineRoutes({
  'GET /api/v1/health': { handler: 'session.health' },
  'POST /api/v1/session': { handler: 'session.login', schema: 'sessionLogin' },
  'GET /api/v1/session': { handler: 'session.current' },
  'DELETE /api/v1/session': { handler: 'session.logout' },
})
