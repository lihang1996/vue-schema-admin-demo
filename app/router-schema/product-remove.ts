import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'
import { VERSION } from '../../server/schema-parts.ts'

export default defineRouteSchema({
  query: { type: 'object', additionalProperties: false, properties: { version: VERSION } },
})
