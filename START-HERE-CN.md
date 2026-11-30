# 新对话接手入口：贝小果 Next

## 项目定位

xiaobei206/beixiaoguo-CF-next 是匿名客户端直连分级实验线。它不是只为浏览器 CORS 写的诊断器，也不能把所有内容传输默认改成 CF 代理。目标是完整保留 CF 版应用能力，并能在一处切换直连程度、收集可靠证据。

## 当前架构 v0.1.26

- 主页：从维护仓库迁入的完整 CF UI 和 Pages/Workers API，保留全功能以及前端+边缘 DEBUG。
- 默认混合模式：匿名 API/设备注册由同站 CF 函数执行；普通非受保护媒体由浏览器直连；CENC 保护媒体由 CF Range 解密。
- 全直连实验：/direct.html，浏览器运行 Go/WASM SDK，直接请求设备注册、匿名读取和播放模型，媒体由浏览器直接请求。全直连页带独立 DEBUG。
- 主页 DEBUG 里可一键切到全直连；全直连 DEBUG 可切回混合模式。
- 匿名资料使用本地 IndexedDB，收藏与历史使用本地 localStorage；本站无账号和持久用户数据库。

## 当前故障背景

用户在 v0.0.6 点“加载推荐”时得到 openhongguo: transport failure: https://log5-applog-lq.fqnovel.com/service/2/device_register/。SDK 错误信息掩盖了底层浏览器 Fetch 错误。v0.1.26 全直连 DEBUG 新增实际 transport 请求/错误事件，以主机路径、方法、状态/响应头、错误名文字和耗时定位真实失败；不能未经证据就把原因定为 CORS。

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

确认本轮完整 CI，然后只在独立 HTTPS 测试站实测混合模式与全直连模式，比较真实注册/API/媒体阶段与 DEBUG 包；不要把用户流量切换到生产版本。
