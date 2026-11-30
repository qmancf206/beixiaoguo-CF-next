# 新对话接手入口：贝小果 Next

## 项目定位

xiaobei206/beixiaoguo-CF-next 是匿名浏览器客户端直连分级实验线。目标是完整保留贝小果 CF 版功能，同时以可切换、可诊断的方式探索浏览器直连。它不是要把全部媒体默认改成 CF 代理，也不是只为 CORS 写的诊断器。生产参考仓库 xiaobei206/beixiaoguo-CF 必须保持只读。

## 当前阶段：v0.1.36，A/B 技术路线重新评估

- v0.1.36 应用代码基线：40d198fbe58c0e828904b35a7fb78b337a7442be；A/B 文档汇总提交：1253482c5225de5c98d7f3719f77ea1106640768；CI [Run #73 通过](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46429653963)。
- 默认 CENC 兼容模式继续经 CF Range/WASM 解密，不因路线 A 的失败而改变生产基线。
- 路线 A：原生 HTMLVideoElement + EME ClearKey 直接访问上游媒体，不经 CF 中转正文。v0.1.36 Edge 158 与 Firefox 161 实测仍未证明实际播放成功；最新结果整理在 docs/direct-connect-validation.md。
- 路线 B：浏览器 Fetch 直接对上游读取 Range，复用/移植仓库中现有 CENC MP4 布局解析和 AES-CTR 解密逻辑到浏览器/WASM，再把解密后的媒体交给原生播放器。B 不依赖 EME，但需要自己完成分段读取、MP4 初始化/样本处理、MSE 或等价交付、seek、取消与缓冲。完整播放管线当前尚未实现/验收。
- 路线 A 的阻塞不自动证明 B 不可行；同样，CENC WASM ping、Fetch Range 206、CI 通过均不等同于实际视频播放成功。
- 供外部技术评审的独立、可直接转交文档：[docs/AI-STUDIO-REVIEW-CN.md](docs/AI-STUDIO-REVIEW-CN.md)。下一步是在确认本轮日志后请 AI Studio 重点评审 EME 配置分层诊断、真实 codec 识别及 B 的最小可行播放器架构，再决定要实现的原型边界。

## 最新浏览器证据摘要

- Firefox 161 / v0.1.36：候选 hvc1、hev1 与 AAC 的 videoCanPlayType/audioCanPlayType 均为 probably，MediaSource.isTypeSupported 均为 true；但 episode 3、4 的 requestMediaKeySystemAccess 返回 NotSupportedError，后续 EME/播放阶段未运行。
- Edge 158 / v0.1.36：候选能力检查也显示支持。episode 4、5 的一些尝试通过 EME access、createMediaKeys、setMediaKeys 和媒体源赋值，但采集窗口只证明播放器处于 waiting（readyState=0、duration=null、无缓冲）；未见可以确认播放成功的 loadedmetadata/playing 证据。不可把这条等待日志断言为永久失败，也不可说已成功。
- 所有别名推导出来的 HEVC profile/level 尚未用完整 MP4 hvcC 确认；先前 64 KiB probe 中 moov 声明尺寸约 175–271 KiB，样本不足以含完整 hvcC。
- 独立测试站日志使用的是 v0.1.36，但 CI 通过并不证明所有最新资源在每次部署都已刷新；测试站/浏览器实际运行版本应按 DEBUG 和资源缓存标识确认。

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

v0.1.36 代码 Run #72 全绿后，部署到独立测试 Pages，使用同一受保护分集在 Edge 158 和 Firefox 161 各试一次。首先检查新增的 playback.cenc.eme-direct.codec-support：逐个查看 videoCanPlayType、audioCanPlayType、videoMediaSourceSupport、audioMediaSourceSupport 与 capabilityBasis。若仍报 Format error，再结合 DevTools Network 中原生 video 实际请求的 Range/响应，并继续解析完整 hvcC；Range Fetch 的 206 不等于原生 video 已成功读取。默认 CF/WASM Range 解密保持不变，生产流量不动。
