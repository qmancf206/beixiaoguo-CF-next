# 贝小果 Next：客户端直连重构线

这是独立于现有 beixiaoguo-CF 的下一代客户端直连实验仓库。目标是把视频链路尽可能从 Cloudflare 中转转移到用户自己的浏览器，而不是继续扩大 CF 视频代理和预缓存。

> **真实状态：端到端播放尚未实现。** 用户已在 3 条媒体 URL 上手动验证开头和近端偏移 Range，6/6 次精确通过。Next 现新增 CENC Go/WASM parser/bridge 原型与运行时自检，但尚未连接真实播放模型、内容密钥或播放器；API Fetch TypeError 仍待 DevTools 证据分类。

## 两条开发线如何分工

| 代码库 | 作用 | 默认策略 |
|---|---|---|
| [现有贝小果 CF](https://github.com/xiaobei206/beixiaoguo-CF) | 生产维护线；现有部署由 Pages 前端、Workers 接口等组件构成 | 保持稳定，修复生产问题；未经用户明确要求不在此仓库重构 Next |
| 本仓库 | Next 客户端直连重构线 | 当前主要开发目标：先证明浏览器访问能力，再逐阶段实现 SDK、CENC、播放与本地缓存 |

Pages 与 Workers 是部署组件，不是两条独立的产品开发线。Next 先作为独立静态 HTTPS 网站测试；在证据表明确有必要之前，不额外引入 Worker。详见 [项目边界和路线图](docs/PROJECT-BOUNDARIES-CN.md)。

## 新对话无缝接手

只需告诉新对话 GPT：

> 接手 https://github.com/xiaobei206/beixiaoguo-CF-next 开发。

接手者必须先阅读 [START-HERE-CN.md](START-HERE-CN.md)，并按该文档核对 GitHub 当前代码、CI 和进度。项目目标、禁止事项、验证标准和交接格式均写在仓库，不依赖聊天记忆。

## 当前阶段：阶段 0 — 可行性诊断

- 诊断器 v0.0.5 提供“一键综合诊断”：媒体 Range、两个只读 API、浏览器能力与 CENC WASM ping 按固定顺序收集，失败项不会阻止其余独立检查。
- 批量输入最多 5 条当前有效的 HTTPS 媒体 URL。默认“补齐缺口”只测每个样本的 1 MiB 远端偏移；也可选择全量模式，每条 URL 依次测试开头、近端和 1 MiB 偏移。总上限为 15 个串行请求，每次最多读取 1 KiB；若源站忽略 Range 并返回 200，会取消响应体，避免下载整集。
- 单项探测按钮仍保留，单次手动 Range 点击只发起一个请求。批量流程结束后自动清空媒体 URL 输入，并提供脱敏汇总报告；报告包含历史 6/6 的近端 Range 结果作为独立历史证据，不把它们混算成本轮实测。
- 页面不自动注册或重置匿名设备，不持久化用户输入的完整媒体 URL，也不把完整 URL 写进日志。
- 浏览器 Fetch 失败时，原因可能是 CORS、DNS、TLS、连接或重定向；不能凭单个 TypeError 判定是 CORS。
- 额外提供本机浏览器能力探测（MSE/MMS、示例 HEVC codec、WebCrypto AES-CTR、OPFS、Service Worker）、脱敏 JSON 导出，以及点击后才运行的 CENC WASM `ping` 自检。该自检只证明本站 WASM runtime/桥接 API 能初始化，不证明真实片源可以解密或播放。
- `npm run build` 需要 Go 1.22+，会将已有的 progressive MP4 CENC parser 编译为 `dist/assets/cenc.wasm`，并将 Go `wasm_exec.js` 复制到公开静态资源目录；若 Linux x64 缺少可用 Go，会下载固定版本并校验 SHA-256。

## 关键源项目

- [开心果 Android](https://github.com/xiaobei206/kaixinguo-android)：匿名 SDK、播放器、Range 解密和本地播放的原生客户端参考。
- [openhongguo](https://github.com/xiaobei206/openhongguo)：匿名红果 SDK；Go 核心有 WASM 构建和可注入 JS transport/profile store。
- [现有贝小果 CF](https://github.com/xiaobei206/beixiaoguo-CF)：可参考 UI、SDK/CENC WASM 相关实现；仍是独立生产线。

## 阅读顺序

1. [START-HERE-CN.md](START-HERE-CN.md)：新 GPT 唯一接手入口。
2. [AGENTS.md](AGENTS.md)：开发规则与安全边界。
3. [PROTOCOL.md](PROTOCOL.md)：技术实施和验收协议。
4. [HANDOFF-CN.md](HANDOFF-CN.md)：最新状态、证据、下一步。
5. [DEVELOPMENT-LOG-CN.md](DEVELOPMENT-LOG-CN.md)：迭代历史。
6. [项目边界和路线图](docs/PROJECT-BOUNDARIES-CN.md)。
7. [架构说明](docs/architecture.md)。
8. [浏览器直连验证表](docs/direct-connect-validation.md)。
9. [测试与部署说明](docs/TEST-AND-DEPLOY-CN.md)。
10. [Cloudflare Pages / Workers 创建与部署教程](docs/WORKERS-AND-PAGES-SETUP-CN.md)。

## 本地运行与测试

需要 Node.js 20+ 与 Go 1.22+，CI 使用 Node 22 和固定 Go 工具链。npm run build 会生成只包含公开网页文件及 CENC WASM 运行时的 dist/，避免将仓库内部文档、测试与开发规则一起发布。

    npm run build
    npm test
    python -m http.server 8080

打开 http://localhost:8080。localhost 的安全行为不一定等同独立 HTTPS 测试域名；最终 CORS 结论应在实际部署来源和目标浏览器中测得。

## 重要约束

- 不使用 mode: no-cors 伪装绕过 CORS。
- 不把完整媒体 URL/query、Cookie、匿名设备 token、匿名设备档案或内容密钥存进 Git、日志或 issue。
- 不进行自动匿名注册/重置、批量请求或整集下载。
- 每次代码/测试/配置更改都要在同一逻辑提交中更新 HANDOFF-CN.md 与 DEVELOPMENT-LOG-CN.md。
- 未经用户明确要求，禁止修改生产仓库和生产部署。
