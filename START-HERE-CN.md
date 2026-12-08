# 新对话接手入口：贝小果 Next

## 项目定位

xiaobei206/beixiaoguo-CF-next 是匿名浏览器客户端直连分级实验线。目标是完整保留贝小果 CF 版功能，同时以可切换、可诊断的方式探索浏览器直连。它不是要把全部媒体默认改成 CF 代理，也不是只为 CORS 写的诊断器。生产参考仓库 xiaobei206/beixiaoguo-CF 必须保持只读。

## 当前阶段：v0.1.57 — Route B 首个 GOP 双轨 fMP4 原型

- Go/CENC 已增加样本表解析与双轨分段封装：video/audio 独立 Init Segment 与 GOP Media Segment，Range 合并后原地 CENC 解密；`trun` version 1 signed CTO / sample flags 纳入实现。
- Init Segment 把 protected `encv/enca` sample entry 清流化为 `hvc1/mp4a`，移除 CENC box；内存 `moov` 复用 DPB-aware HEVC Level 归一化并更新 hvcC/VPS/SPS。
- CENC WASM 新接口：`fmp4Info`、`buildInitSegments`、`buildGopSegments`。主页 DEBUG 新增“路线 B · 首个 GOP 播放验证”，尝试双 SourceBuffer append 并观察 loadedmetadata/loadeddata/playing。
- 主页设置中的 Route B 仍 disabled；预检/MSE 原型不能替代真实浏览器的有声验收，且当前只加载一个 GOP，没有连续播放、seek、缓冲回收或跨设备保证。
- Route A 不出现在主页选项；全直连源码保留独立页面；兼容模式依旧是实际播放基线。本轮不部署独立测试站或生产 CF。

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

确认 v0.1.46 提交后的 GitHub Actions 全绿，再将其部署到独立测试 Pages（不触碰生产）。Edge 158 打开同一受保护分集，选择路线 A 后在 DEBUG 点击“路线 B · Range/WASM 预检”。重点查看 route-b.range-probe 是否返回 206 且 Content-Range 可读、route-b.layout-opened 是否识别到受保护 CENC layout、decrypt-window 的 changedByteCount 是否大于 0，以及真实 hvcC/AAC 对应的 MSE codec capability。预检通过仍不等于能播放；下一阶段需要构造 fMP4 并实际 append 到 MSE。
