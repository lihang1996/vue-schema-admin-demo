# T7.4 接入复核在 Demo 仓库里的留存

框架仓库的 [T7.4 验收记录](https://github.com/lihang1996/vue-schema-admin/blob/HEAD/docs/t7.4-access.md)描述了完整的复核过程。本目录保存与 Demo 有关的证据：

| 内容 | 说明 |
| --- | --- |
| [baseline/](baseline/) | 换用统一候选包之前的历史产物：零售使用的 K08 包的摘要记录、CRM 使用的 `-crm.tgz`，以及 K08 时期的框架消费报告。两份包版本号相同但内容不同，按 SHA-256 区分 |
| [screenshots.mjs](screenshots.mjs) | 文档截图脚本：启动真实的生产预览与本机 Chrome，截图过程中不写入数据 |
| [README.md](README.md) | 本文件 |

## 历史包的摘要

| 文件 | SHA-256 | 来源 |
| --- | --- | --- |
| `lh199.123-vue-schema-admin-0.1.0-alpha.1.tgz`（原 `-k08.tgz`） | `96235a35892b2cd0926a5eb13bf9bbf5c38ed0f45244a81c95fba3a384584acd` | T7.2 的 K08 验收包，零售后台此前使用 |
| `lh199.123-vue-schema-admin-0.1.0-alpha.1-crm.tgz` | `510bd0cff9854b1b629253d7af9b354a45f49c4055d5d0b20db77f35ac83522d` | T7.3 的 CRM 修复包，模拟 CRM 此前使用 |
| `consumer-report-k08.json` | — | K08 时期的框架消费矩阵报告（原 `artifacts/consumer-report.json`） |

T7.1 的原包另存在 [`docs/t7.1-k07/baseline/`](../t7.1-k07/README.md)。

## 重拍截图

```sh
demo="$PWD"
tools="$(mktemp -d)"
npm install --prefix "$tools" playwright-core@1.66.0
node docs/t7.4-access/screenshots.mjs --out "$demo/docs/images" --tools "$tools"
```

脚本会构建零售后台与模拟 CRM、用一份临时的初始数据启动接口服务，在 1440 × 960 与 390 × 844 两个视口下截图，结束后关闭服务并删除临时数据。需要本机安装 Google Chrome，可用 `CHROME_PATH` 指定路径。
