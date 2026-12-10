# PROTOCOL.md — Next 连接分级与验收协议

## 1. 默认架构

Next 保留完整 CF 应用和全直连实验；混合模式默认是 CF Range 解密兼容模式，主页播放设置提供路线 A（原生 EME、视频正文直连）与 Route B（浏览器 Range/WASM CENC 连续双轨 MSE）实验选项。Route B 的代码路径已开放，但首帧、音频、片尾静音、长暂停恢复与跨 GOP seek 仍必须在真实浏览器中分别验收；CI、WASM build 与 runtime smoke 不等于真实媒体播放证明。主页 DEBUG 仍可独立打开 /direct.html；全直连页会自动初始化 SDK 并尝试加载推荐，不能再把“初始请求保持关闭”作为当前实现规则。任何路径失败都不静默切换到另一条路径。

## 2. 两种真实链路

### 混合兼容模式（主页默认）

浏览器 → 同站 `/api/v1/*` → Cloudflare Pages Functions/Worker → openhongguo SDK/上游 API。普通非保护媒体由 HTMLVideoElement 直连上游；CENC 受保护媒体由 CF 按 Range 逐段读取、解密并返回浏览器。

### 混合路线 A（主页实验选项）

API 和播放模型仍由 CF 处理，播放信息通过 no-store 响应把短时上游地址及 ClearKey 临时交给当前页面；HTMLVideoElement + EME ClearKey 直接向上游请求视频正文，绕过 `/api/v1/media/*`。密钥不得进入 DEBUG、localStorage、观看历史或服务器日志。此模式失败不自动回退；Route B 是另一条独立实验路径，二者必须分别验证，不得把任一模式的播放事件等同于有声验收。

### 全直连实验（/direct.html）

浏览器 Go/WASM SDK 直接请求 log5-applog-lq.fqnovel.com/service/2/device_register/ 等上游端点，再进行发现/搜索/详情/分集/播放模型读取，媒体 URL 交给浏览器播放器。浏览器无法控制自定义 Cookie 请求头，也无法从脚本读取所有 Set-Cookie；CORS/OPTIONS、跨站 Cookie、签名头与媒体 codec/EME 是这条实验链路需验证的真实边界。

全直连 DEBUG 的 transport.request / transport.response / transport.error 事件记录方法、host/path、query key 名、请求头名、body 字节数、耗时、浏览器实际暴露的相关响应头、错误名和错误文本。它不会把浏览器不可读的预检状态或响应头编造成已知结果。

## 3. 匿名与本地数据

不创建本站账号/密码或持久用户数据库。全直连 SDK 档案放浏览器 IndexedDB；收藏和播放历史放 localStorage。混合模式的 CF SDK/profile 只在运行实例内存暂存，不写 KV/D1。用户主动加载或搜索才开始真实匿名 SDK 流程；页面初始加载不注册设备，任何失败都不自动重置或轮换匿名档案。

## 4. 调试和验收纪律

- DEBUG 事件必须能区分：SDK/WASM init，匿名设备注册，API HTTP 状态/浏览器 Fetch，响应 JSON，播放模型，媒体加载、waiting/stalled/error，CENC layout/Range/解密和播放器状态。
- 混合路线 A 必须区分 EME/URL configured、encrypted initData、loadedmetadata media-opened 与 media-open-failed。错误码 4 后可用单字节 Range CORS 探测，但仅凭 probe 失败不能断言一定是 CORS；不记录签名 URL，响应头后立即取消正文。
- TypeError: Failed to fetch 只能说明 Fetch 未返回脚本可读的 Response。除非拥有 Network/服务器证据，不得声称一定是 CORS、DNS、TLS 或上游封禁。
- 不记录完整签名 URL、Cookie 值、签名头、匿名档案和内容密钥。诊断时保留有用的 host/path、query key 名、状态码与错误信息。
- GitHub CI 只证明其覆盖的编译、静态断言、Mock 和运行时 smoke。真实上游读取、目标浏览器直连、实际媒体解码和独立测试站部署要分别验收。
- 生产仓库、生产域名、Pages 绑定与 Worker route 未经用户明确授权不得更改。

## 5. 构建

npm test 完成 SDK/JS/WASM 构建与测试。CI 同时构建 Pages Functions 并启动本地 smoke、Workers dry-run 并启动本地 smoke。发布版本时同步 VERSION、package.json、API 版本、前端缓存 query 与所有文档。
