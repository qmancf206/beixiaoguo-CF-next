# 新对话接手入口：贝小果 Next

## 项目定位

xiaobei206/beixiaoguo-CF-next 是匿名客户端直连分级实验线。它不是只为浏览器 CORS 写的诊断器，也不能把所有内容传输默认改成 CF 代理。目标是完整保留 CF 版应用能力，并能在一处切换直连程度、收集可靠证据。

## 当前架构 v0.1.36

- 主页保留完整 CF UI 与 Pages/Workers API；默认 CENC 仍走 CF Range/WASM 兼容模式。路线 A 显式 opt-in，失败不自动回退；全直连 /direct.html 独立保留。
- v0.1.35 的 Edge 158 / Firefox 161 实测显示上游 codec 为 bytevc1，MP4 64 KiB 样本可见 hvc1、encv、sinf、schm、tenc。这与受保护 HEVC MP4 相符，但完整 moov/hvcC 未获取，实际 profile/level 还未知。
- Edge 同一轮日志既有 EME NotSupportedError，也有 EME 初始化后 Format error（无 encrypted 和 loadedmetadata）；Firefox 对显式 HEVC/AAC 候选返回 NotSupportedError。因此还未证明路线 A 播放成功。
- v0.1.36 在 EME 协商前记录逐个候选的 video.canPlayType() 与 MediaSource.isTypeSupported()，并以 capabilityBasis 区分显式 RFC 6381、别名映射和默认 baseline；媒体打开失败日志也保留同一组标量字段。
- MP4 probe 仍最多读取 64 KiB；moov 尺寸大于样本，不能从当前日志解出完整 hvcC，也不能仅凭 bytevc1 别名确认 codec profile。
- 路线 B 仍等待路线 A 在实际设备完成连续播放、切集和 seek 验收。没有改变默认兼容模式或生产部署边界。CI 的状态见当前交接文档。

## 当前故障背景

Firefox 161 / v0.1.34 使用旧配置可完成 EME 初始化，但随后 code 4；v0.1.35 显式声明 HEVC 候选后，Firefox 的 requestMediaKeySystemAccess 返回 NotSupportedError。Edge 158 / v0.1.35 有些尝试在 EME 协商阶段失败，另一些通过 EME 初始化后报 MEDIA_ELEMENT_ERROR: Format error，均没有确认 encrypted / loadedmetadata。Edge 的 Range probe 返回 206，样本内见 hvc1 与加密标记。这些证据还不足以把根因唯一归于 CORS、密钥或某个 profile。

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

代码 CI Run #67 已通过；下一步确认独立测试 Pages 已部署 v0.1.35（当前尚未确认）。优先 Edge 158 重试同一受保护剧集：检查 `eme-config` 的 codec/能力声明、`requestMediaKeySystemAccess` 是否完成、是否到达 `createMediaKeys` 和 `assign-media-source`。随后 Firefox 161 用同一分集对照，检查 `topLevelBoxes` / `codecMarkersSeen` / `contentRange` 及 `encrypted` / `media-opened`。若仍 code 4，再结合 DevTools Network 中原生 video 的实际 Range/响应排查；Fetch probe 的 206 不等于 video 已成功读取。默认 CF/WASM Range 解密保持不变，生产流量不动。
