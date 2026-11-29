# 贝小果 Next 当前交接状态

## 最新真实实测与本轮开发（2026-11-30）

- 用户手动完成 6 次媒体 Range 请求，覆盖 3 个不同样本编号，全部精确通过。三个样本都使用主机 `v3-reading-video.qznovelvod.com`，最终 Host 相同、无重定向，HTTP 全部为 206，每次实际读取 1024 字节，Content-Length 全部为 1024，Content-Range 与请求区间完全吻合；Accept-Ranges 均未暴露。
- 样本 1：文件大小 24,371,281 字节；`bytes=0-1023` 29 ms、`bytes=1024-2047` 24 ms。
- 样本 2：文件大小 9,462,706 字节；开头区间 354 ms、近端非零偏移 30 ms。
- 样本 3：文件大小 13,610,636 字节；开头区间 320 ms、近端非零偏移 24 ms。
- **结论范围：**这些结果足以证明，在本次浏览器/测试来源与所测 3 条当前有效 URL 上，开头和紧邻的非零偏移 Range 正常工作。尚未验证 1 MiB 远端偏移、真实 MP4 的 CENC 解密、播放器或 seek。之前的单次 403 作为历史观察保留，不能抵消这 6 次成功，也不能推断所有 URL 永远成功。
- 本轮开发升级到诊断器 0.0.4：加入 `bytes=1048576-1049599`（1 MiB 远端偏移）手动测试；每次点击仍只发送一个 1 KiB 请求。
- 同时将项目已有的 Go CENC AES-CTR parser/测试移入 Next 独立仓库，新增 Go/WASM bridge、构建脚本和浏览器侧 `assets/cenc-runtime.js`。确定性 Go 测试覆盖整文件/任意分段解密、moov 位置与不同辅助信息形式。页面新增“CENC WebAssembly 运行时自检”，只有点击后才下载本站 WASM 并检查 API ping；此自检不访问媒体 CDN、不需要内容密钥，也不证明真实视频解密成功。
- `npm run build` 现在会构建静态白名单站点并编译 `dist/assets/cenc.wasm`、复制 Go 的 `wasm_exec.js`。构建需要 Go 1.22+；Linux x64 若未安装兼容版本，脚本会下载固定版本并校验 SHA-256。CI 将运行 Go vet/test、WASM 编译和运行时 smoke test、Node 自动测试。
- API 探测仍然返回 Fetch `TypeError` 的历史结果未改变；尚无 DevTools Network 里的 OPTIONS/GET 详情，所以真实 API CORS 根因未知。当前没有连接真实 SDK、真实内容密钥、CENC WASM 与播放器形成端到端链路。

> 本文件是下一轮 GPT 的工作快照。入口与强制规则见 START-HERE-CN.md、AGENTS.md。每轮接手都必须重新核对 GitHub 当前 HEAD 与 CI。

## 仓库定位

- Next 实验仓库：https://github.com/xiaobei206/beixiaoguo-CF-next
- 生产维护仓库：https://github.com/xiaobei206/beixiaoguo-CF
- 默认只修改 Next；未获明确授权不得修改生产仓库、生产域名、Pages 设置或 Worker 路由。
- 整体仍未完成客户端直连播放。Range 的 6 次真实成功是局部网络证据，Go CENC native tests / WASM ping 是独立代码证据，两者不能混称为端到端播放成功。

## 现有能力

- 手动探测主匿名 API 与备用播放 API，使用只读 GET 和故意无效的自定义签名头，不自动注册/重置匿名设备。
- 手动 Range 选项：`bytes=0-1023`、`bytes=1024-2047`、`bytes=1048576-1049599`。每次点击只发起一个请求，用户手动选择样本编号和 URL；最多累计 20 条脱敏结果。
- Range 严格区分精确通过、正文可读但区间未核与失败；非 206 响应体会取消，避免读取整集。
- `internal/cenc`：从本项目生产线现有 Go CENC parser 复制来的 progressive MP4 / CENC AES-CTR 实现与确定性测试；`cmd/cenc-wasm` 提供浏览器调用桥接。
- `assets/cenc-runtime.js` 提供 WASM 初始化、session-scoped Range fetch callback 注册、open/decrypt/close 接口；页面中的自检目前只加载模块并调用 ping，不操作真实播放源。
- 脱敏 JSON schema v4 使用字段白名单，保留媒体样本状态与 CENC runtime self-test 的布尔/体积字段，不导出完整 URL/query、正文、Cookie、token 或内容密钥。
- `scripts/build-static.mjs` 仍使用发布白名单；WASM 与 Go runtime 只写入 `dist/assets`，不会发布开发文档、测试和源码规则。

## 验证与 CI 纪律

- 功能提交 `08d01d953299cb14d16b06cc8e6dc581e9688338` 对应 CI Run [#46325814846](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46325814846) 已全部通过：Go vet/test、静态构建、5 项 Node 语法检查、WASM bridge ping smoke test、16/16 Node 测试。CI 通过不代表 Pages 已部署。
- 当前最新 HEAD 已更新交接文档；代码功能本身在提交 `08d01d953299cb14d16b06cc8e6dc581e9688338` 的 CI 运行中全部通过。仍需确认独立 Next 测试站页脚显示 v0.0.4，不能将生产地址替换为实验站。
- CENC native Go tests 与 WASM ping smoke test证明实现/桥接可构建、可启动；未验证真实节目对应的 key、真实 moov 辅助信息、解密后数据或播放器。
- 线上媒体 Range 最近 6/6 精确通过；远端 1 MiB 偏移待测。API 的 Fetch TypeError 仍需 DevTools Network 证据分类。

## 下一步可执行事项

1. 将 main 部署到独立 Next 测试站（不要改生产部署），确认页脚显示 v0.0.4；点击“加载并自检”检查本站 CENC WASM runtime ping。
2. 独立 Next 测试站部署到 0.0.4 后，先点击“加载并自检”确认 CENC WASM ping 成功。
3. 对样本 1～3 的当前有效媒体 URL 各手动测试一次 `bytes=1048576-1049599`；每次只有一个请求，不发完整 URL。记录是否 206、Content-Range、Content-Length 和实际读取字节数。
4. API TypeError 仍需 DevTools Network 的 OPTIONS/GET 状态和 Access-Control-Allow-* 证据；在确立 SDK 的跨域/签名边界之前，不接入自动注册、真实设备档案或全量业务调用。
5. 远端 Range 稳定后，用 Go fixture 和 WASM bridge 做真实 byte fixture 解密验收，再考虑播放模型和播放器集成。未经验证，不声称真实 CENC 视频可播放。

实测说明见 `docs/direct-connect-validation.md`；构建与部署说明见 `docs/TEST-AND-DEPLOY-CN.md`。
