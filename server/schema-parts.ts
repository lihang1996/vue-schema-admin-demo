/** JSON Schema 片段：多条规则共用的参数与字段定义。放在 app/router-schema/ 之外，避免被当成一条没有被引用的规则。 */

/** 路径参数里的商品编号：不透明字符串，保留前导零。 */
export const ID_PARAM = {
  type: 'object',
  required: ['id'],
  properties: { id: { type: 'string', minLength: 1, maxLength: 40 } },
} as const

export const VERSION = { type: 'integer', minimum: 1 } as const
export const NAME = { type: 'string', minLength: 1, maxLength: 60 } as const
export const PRICE = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER } as const
export const QUANTITY = { type: 'integer', minimum: 1, maximum: 100_000 } as const
export const REASON = { type: 'string', minLength: 1, maxLength: 200 } as const
