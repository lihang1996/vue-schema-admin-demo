// 店铺资质页，只有京东店有，只能查看
const { LICENSE_STATUS } = require('./enums')

module.exports = {
  api: '/api/proj/license',
  schema: {
    type: 'object',
    properties: {
      license_name: { type: 'string', label: '资质名称', tableOption: { 'min-width': 220 } },
      license_no: { type: 'string', label: '证件编号', tableOption: { 'min-width': 200 } },
      issuer: { type: 'string', label: '发证机构', tableOption: { 'min-width': 160 } },
      expire_date: { type: 'string', label: '有效期至', tableOption: { width: 130 } },
      status: { type: 'string', label: '状态', tableOption: { width: 110, comType: 'tag', enumList: LICENSE_STATUS } },
    },
  },
}
