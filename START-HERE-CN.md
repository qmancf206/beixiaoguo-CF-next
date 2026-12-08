# 新对话接手入口：贝小果 Next

## 项目定位

xiaobei206/beixiaoguo-CF-next 是匿名浏览器客户端直连分级实验线。目标是完整保留贝小果 CF 版功能，同时以可切换、可诊断的方式探索浏览器直连。它不是要把全部媒体默认改成 CF 代理，也不是只为 CORS 写的诊断器。生产参考仓库 xiaobei206/beixiaoguo-CF 必须保持只读。

## 当前阶段：v0.1.54 — P0 稳定性修复；Route B B1 设计冻结

- openhongguo 正式 v1.0.8 固定 commit：`1868fed07a6cbeb72fbef76d0730d89d7476ecde`；根目录 go.mod 与可选独立 WASM 构建入口已统一到 v1.0.8。
- Route B 的 cenc-probe、wasm_exec、cenc-range.wasm 缓存键统一为 0.1.54；服务端与浏览器端 Go WASM 都监控 ready 后异常退出和意外正常退出，generation/Promise identity 防止旧实例误清理新实例。
- 主站预取缓存按 episode + 发起请求时的画质匹配；过期、无画质标记或画质不一致的缓存不进入播放。DEBUG 换行已修复。
- Direct 构建会复制 cenc-probe.js 与 wasm-runtime-lifecycle.js，防止生成资产漂移。
- B1 设计采用音视频双 SourceBuffer、Go/WASM 双轨 Init/Media Segment 生成、trun version 1 signed composition offsets、sample_flags / first_sample_flags、AAC elst/roll 保真和 HEVC DPB-aware 内存归一化。
- AAC priming 不将 timestampOffset 配合 appendWindow 裁剪未经验证地视为 decoder preroll；HEVC 修复需同步更新 hvcC 和 VPS/SPS 参数集。
- 本版本尚未实现 B1 重封装或真实播放。CI、独立测试站部署、浏览器播放是不同证据；生产 CF 保持只读。
- P0 源码最终验证提交：`ae9998ca5ee89419f40a726a0ada4ca9e0cf9462`。
- GitHub Actions CI Run [#48061859545](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48061859545) 已成功：Linux `npm test`、SDK/WASM smoke、Pages Functions bundle/runtime smoke、Workers dry-run/runtime smoke，Windows `npm test` 全部通过。
- Experimental Release Run [#48061859341](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48061859341) 已成功；`v0.1.54` prerelease 已发布：[Release 页面](https://github.com/xiaobei206/beixiaoguo-CF-next/releases/tag/v0.1.54)，包含 `beixiaoguo-cf-next-v0.1.54-build-info.txt`。
- 验证的代码提交：`ae9998ca5ee89419f40a726a0ada4ca9e0cf9462`。CI/Release 只验证自动化构建与模拟运行时；尚未部署独立 HTTPS 测试站、未做真实浏览器 Route B fMP4 append/出画有声/seek 验收，生产 `beixiaoguo-CF` 保持只读。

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
