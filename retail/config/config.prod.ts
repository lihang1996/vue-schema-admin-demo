// 生产：端口与数据文件来自环境变量，演示工具关闭（相关接口返回 404）。
export default {
  server: { host: process.env['HOST'] ?? '0.0.0.0', port: Number(process.env['PORT'] ?? 7001) },
  dataFile: process.env['DATA_FILE'] ?? 'data/retail.json',
  demoTools: false,
}
