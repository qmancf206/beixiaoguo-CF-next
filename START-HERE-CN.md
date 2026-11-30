# 新对话接手入口：贝小果 Next

## 项目定位

xiaobei206/beixiaoguo-CF-next 是匿名客户端直连分级实验线。它不是只为浏览器 CORS 写的诊断器，也不能把所有内容传输默认改成 CF 代理。目标是完整保留 CF 版应用能力，并能在一处切换直连程度、收集可靠证据。

## 当前架构 v0.1.34

- 主页：从维护仓库迁入的完整 CF UI 和 Pages/Workers API，保留全功能以及前端+边缘 DEBUG。
- 混合模式保留两条 CENC 路线：默认兼容模式走 CF Range 解密；可选路线 A 通过 CF 获取播放信息，受保护视频正文由浏览器原生 EME ClearKey 直连上游。
- 全直连实验：/direct.html，浏览器运行 Go/WASM SDK，直接请求设备注册、匿名读取和播放模型，媒体由浏览器直接请求。全直连页和 DEBUG 继续独立保留。
- 路线 B（本地 Range/WASM CENC）在路线 A 完成真实设备验证后再推进。任何路径失败都保持可见，不自动切换，避免污染实验结论。
- 主页 DEBUG 里可一键切到全直连；全直连 DEBUG 可切回混合模式。
- 匿名资料使用本地 IndexedDB，收藏与历史使用本地 localStorage；本站无账号和持久用户数据库。
- 自动化状态：v0.1.32 Run #57 与 v0.1.33 Run #46397664623 均通过。v0.1.33 的 Firefox 实测从 403 恢复到 206，但 native video 仍不打开；Edge 实测在 `.start` 后未出现 `.configured`。v0.1.34 增加 EME 阶段日志与 code 4 后最多 64 KiB 的 MP4 头部采样；[本轮 CI](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46400062564) 正在运行，测试站部署待核验。

## 当前故障背景

全直连的旧故障仍是直接浏览器调用 `device_register` 时 Fetch 失败；混合模式 API 与注册正常。路线 A 在 Firefox 上 Range 可读但 native video 未触发 `encrypted`；Edge 上则在 EME `start` 后缺少 `configured`，当前首先需要检查 Key System / MediaKeys 初始化阶段。v0.1.34 增加阶段事件和 MP4 有界采样；全直连、路线 B 仍是独立路线。

## 每轮强制动作

1. 检查 main 最新 SHA、PR/分支状态、CI 工作流和实际文件树。
2. 阅读本文件、AGENTS.md、PROTOCOL.md、HANDOFF-CN.md、DEVELOPMENT-LOG-CN.md、docs/PROJECT-BOUNDARIES-CN.md、docs/architecture.md 与 docs/direct-connect-validation.md。
3. 核对 openhongguo 当前源码和版本，再开发签名、匿名档案、媒体请求与 CENC 相关代码。
4. 尽量一次完成一组相关实现，补齐单元测试、构建和交接文档；不要每做一小步就要求用户来回测试。
5. CI、真实浏览器、独立测试站部署、生产部署是不同证据，不能混为一谈。

## 核心文件

- public/index.html、public/assets/app.js、public/assets/app.css：迁入的完整 CF 版应用。
- functions/api/v1/[[path]].js、functions/media-session.js、functions/cenc-runtime.js：匿名 API、DEBUG、媒体会话与 CENC 边缘处理。
- assets/app.js、assets/openhongguo-runtime.js：全直连试验页的源码。
- cmd/openhongguo-wasm/ 与 scripts/build-openhongguo.mjs：用当前 SDK 源码构建浏览器桥接 WASM 与 CF/Worker SDK。
- scripts/check-static.mjs、scripts/smoke-pages-runtime.mjs、scripts/smoke-worker-runtime.mjs、tests/browser-client.test.mjs：构建、运行时与直连诊断回归。

## 下一步第一动作

先确认 v0.1.34 CI 和独立 HTTPS 测试站版本；在 Edge 158 复测并找 `init-stage` 最后完成/开始的阶段与 `init-error`。若已到媒体源阶段，再查看 MP4 头部摘要并用 Firefox 对照。默认 CF/WASM Range 解密保持不变，生产流量不动。
