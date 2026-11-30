# 新对话接手入口：贝小果 Next

## 项目定位

xiaobei206/beixiaoguo-CF-next 是匿名客户端直连分级实验线。它不是只为浏览器 CORS 写的诊断器，也不能把所有内容传输默认改成 CF 代理。目标是完整保留 CF 版应用能力，并能在一处切换直连程度、收集可靠证据。

## 当前架构 v0.1.35

- 主页：完整 CF UI 和 Pages/Workers API，保留发现、搜索、详情、收藏、历史、播放与前端/边缘 DEBUG。
- 混合模式的 CENC 默认路线仍为 CF Range/WASM 解密；路线 A 由 CF 提供播放信息，浏览器原生 EME ClearKey 直连媒体正文，显式 opt-in，失败不自动回退。
- v0.1.35 的 EME 配置按所选流 codec 声明 `videoCapabilities` / `audioCapabilities`；支持 RFC 6381 标记及 H.264、HEVC/ByteVC1、AV1、VP9、AAC 常见别名。未知编码使用保守 H.264/AAC 协商基线；它只提供协商候选项，不证明实际流采用该编码或浏览器能解码。
- MP4 有界采样最多读取 64 KiB，DEBUG 保存 `topLevelBoxTypes`、`topLevelBoxes`、`boxMarkersSeen`、`codecMarkersSeen` 等标量摘要，不记录媒体字节、签名 URL 或密钥。
- 全直连实验 `/direct.html` 继续独立，使用浏览器 Go/WASM SDK 直连匿名 API；主页 DEBUG 可进入，全直连 DEBUG 可返回主页。
- 路线 B（本地 Range/WASM CENC）待路线 A 在真实设备完成连续播放、切集、seek 验收后再推进。任何路径失败都不静默切换。
- 匿名资料在本机 IndexedDB；收藏/历史在本地 localStorage；本站无账号和持久用户数据库。
- CI：v0.1.35 最终代码提交 `0ac7d91d5a682f6d27e524da2dee3e1937454f3c` 的 [Run #67](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46405658488) 已全绿，Windows npm test 与 Linux build-and-smoke 均通过。用户日志中的测试站版本仍为 0.1.34，v0.1.35 部署尚未确认。用户提供的测试站日志为 v0.1.34；v0.1.35 尚未确认部署。

## 当前故障背景

Firefox 161 / v0.1.34：`requestMediaKeySystemAccess`、`createMediaKeys`、`setMediaKeys`、`assign-media-source` 全部完成，但媒体元素在 `encrypted` 与 `loadedmetadata` 前报 code 4；四个分集的 Fetch Range probe 返回 206、`video/mp4`、`ftyp/isom`。Edge 158 / v0.1.34：在 `requestMediaKeySystemAccess` 阶段报 `NotSupportedError`。源码当时的 EME config 只含 `initDataTypes` / `sessionTypes`，没有 audio/video capabilities；Chromium 对两组能力同时为空的配置会拒绝。v0.1.35 已补能力声明并强化 MP4 摘要，但尚无新浏览器实测。全直连旧问题与路线 B 仍独立。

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
