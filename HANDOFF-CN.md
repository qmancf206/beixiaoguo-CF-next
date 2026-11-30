# 贝小果 Next 当前交接状态

## 当前交付：诊断器 v0.0.5

- 新增“一键综合诊断”总控：依次执行媒体 Range、主/备用 API、浏览器能力检测、本站 CENC WASM ping；结果集中呈现，失败项不阻止其他独立检查。
- 媒体区支持每行一条 URL，最多 5 条。默认“补齐缺口”只测试每条 URL 的 `bytes=1048576-1049599`；全量模式依次测试开头、近端和远端偏移，最多 15 次串行请求。
- 每次媒体请求最多读取 1 KiB。若源站忽略 Range 返回 200 或返回非 206，取消响应体，不下载整集。输入地址不写入日志、存储或报告，批量流程结束会清空本次 URL 输入。
- 报告 schema 升至 v5，新增综合测试状态、耗时、计数、失败/跳过信息，以及历史 Range 证据的独立记录。历史 6/6 不混入本轮实时测试计数。
- 单项按钮保留供局部复测；推荐先使用总控按钮，一次取得所有能在浏览器自动运行的证据。回归测试现已同步检查综合运行期间的按钮防重入保护。
- CI 和 Pages 部署状态以本次提交后的实时结果核对；CI 通过不代表独立测试站已部署。不能修改生产仓库或生产部署。

## 已知实测基线

- 2026-11-30，用户提供 3 个媒体样本共 6 次 Range 结果，开头与近端偏移均 HTTP 206、每次正文 1024 字节，Content-Length 均为 1024，Content-Range 与请求吻合：6/6 精确通过。原始 URL 未保留。
- 新增的 1 MiB 远端偏移尚需在更新后的独立测试站用当前有效 URL 测试。
- 主 API 与备用播放 API 的旧探测都返回 Fetch TypeError；因为没有 OPTIONS/GET 与 Access-Control-Allow-* 的 DevTools 证据，根因仍未知，不能自动判断为 CORS。
- CENC Go/WASM bridge 的 Go tests、WASM 构建和 runtime ping smoke test 已在此前功能提交的 CI 通过；尚未验证真实 MP4 的 CENC 解密、播放模型、播放器、seek、本地缓存或端到端播放。
- 旧版生产仓库 `xiaobei206/beixiaoguo-CF` 与 Next 研发仓库必须保持隔离；未经用户明确授权不得变更生产域名、Pages 设置或 Worker 路由。

## 下一步

1. 核对 v0.0.5 功能提交触发的 GitHub Actions：`go vet`、`go test`、静态构建、WASM smoke test 与 Node tests。
2. 将 v0.0.5 部署到独立 Next 测试站，确认脚注版本后，一次性填写 3～5 条当前有效 URL，保留默认“补齐缺口”，点击“运行全部诊断”。只有确实需要重新验证每条样本的三个区间时才选全量复测。
3. 将脱敏 JSON 交回开发对话。只有 API 探测失败时才补充 DevTools Network 中必要的 OPTIONS/GET 与 CORS 响应头证据；不要分享完整 HAR 或签名 URL。
4. Range 远端偏移与 WASM 浏览器 ping 有证据后，推进确定性 fixture 的 WASM 分段解密验收，再评估浏览器 SDK 与播放模型接入。

入口：[START-HERE-CN.md](START-HERE-CN.md)。开发规则：[AGENTS.md](AGENTS.md)。验证方法：[docs/direct-connect-validation.md](docs/direct-connect-validation.md)。
