/**
 * 本地环境的服务端配置。只在 Node 侧读取，不会打进浏览器包。
 * 端口、数据文件与令牌密钥来自环境变量：把 .env.example 复制为 .env 后可以修改。
 * 令牌密钥不配置时每次启动随机生成，重启后需要重新登录。
 */
const env = process.env

export default {
  server: { port: Number(env['VSA_PORT'] ?? '7001') },
  dataFile: env['VSA_DATA_FILE'] ?? 'data/demo.json',
  authSecret: env['VSA_AUTH_SECRET'] ?? '',
}
