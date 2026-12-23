// 本地开发与验收：只监听本机，打开演示工具（重置数据、故障注入）。
export default {
  server: { host: '127.0.0.1', port: Number(process.env['PORT'] ?? 7001) },
  dataFile: process.env['DATA_FILE'] ?? 'data/retail.json',
  demoTools: true,
}
