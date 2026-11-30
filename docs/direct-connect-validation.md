# 客户端直连分级验证计划与结果表

## 当前结论（v0.1.34）

Next 保留完整全直连实验，并在混合模式内新增可选路线 A。主页 DEBUG 仍可进入 `/direct.html`，全直连页 DEBUG 仍可返回主页；三条路径相互独立，不做静默回退。

| 路线 | API / 播放信息 | 受保护媒体正文 | 用途 |
|---|---|---|---|
| 混合兼容模式（默认） | 同站 CF Pages Functions/Worker | CF 按 Range 读取并解密 | 可用基线与回退选项（需手动选择） |
| 混合路线 A | 同站 CF Pages Functions/Worker | 浏览器直连上游 + 原生 EME ClearKey | 验证视频正文绕过 CF 是否更流畅 |
| 全直连实验 | 浏览器 Go/WASM SDK 直接访问匿名 API | 浏览器直连上游 + 尝试 EME ClearKey | 单独测量设备注册/API 直连边界 |

## 用户已提供的真实证据

2026-11-30，用户在 Firefox 161 / Windows 的 0.1.31 测试站中切换到路线 A：CF 的 `/api/v1/play/:episodeId` 返回 200，事件记录媒体 host 为 `v3-reading-video.qznovelvod.com`，`contentKeyPresent=true`；前端随后记录 `configured`（旧版为 `ready`）和 `player.media.waiting`，接着 `player.media.error` 的 code 为 4、message 为 `Failed to open media`，且失败前未见 `encrypted` initData 事件。该证据将故障缩小到浏览器打开上游媒体/暴露 EME 初始化数据的阶段；CORS、CDN 网络、Content-Type、容器/编码兼容性仍需区分。

v0.1.32 的 Firefox 161 实测在路线 A 的单字节 Range probe 返回 HTTP 403；v0.1.33 设置 `referrerPolicy=no-referrer` 后 probe 恢复为 HTTP 206，但原生 `<video>` 仍没有 `encrypted` 或 `loadedmetadata`，最终报 `MEDIA_ERR_SRC_NOT_SUPPORTED`。Edge 158 的 v0.1.33 日志中出现 `.eme-direct.start` 后没有 `.configured`、`.media-open-failed` 或 probe，因此要先分辨 EME 初始化阶段是否失败。

v0.1.34 对 `requestMediaKeySystemAccess`、`createMediaKeys`、`setMediaKeys`、媒体源设置和初次播放记录 started/completed/init-error；只有媒体 code 4 才执行有界 `Range: bytes=0-65535` 探测，最多读取 64 KiB，只记录 ISO-BMFF/MP4 box 摘要、Content-Range 与长度，不保存正文或签名 URL。

2026-11-30 的 v0.1.32 实测已返回 `corsAccessible=true`，但 HTTP 状态为 403、Content-Type 为 `video/mp4`、Range 没有返回 206；第 3–6 集重复得到相同模式。说明 CORS 探测响应可读，实际请求被上游拒绝，不能再把它描述为纯 CORS 失败。v0.1.33 尝试对 HTMLMediaElement 和 probe 统一设置 `referrerPolicy=no-referrer`，并只记录最终响应 host（不含 URL/path/query）、HTTP 错误分类。该假设仍需真实测试。

用户在 v0.0.6 点击“加载推荐”后见到：

openhongguo: transport failure: https://log5-applog-lq.fqnovel.com/service/2/device_register/

这表明 SDK 卡在真实匿名读取前的设备注册传输阶段，没有到推荐数据解析。旧桥接将底层 Fetch error 包成通用 transport failure。仅凭此字符串不能判断究竟是 CORS/OPTIONS、TLS、DNS 或网络错误，必须读取当前版本全直连 DEBUG 的 transport.error，并在独立 HTTPS 浏览器中验证。

## v0.1.32 自动化验证状态

- v0.1.32 Run #57 和 v0.1.33 Run #46397664623 已通过 CI；v0.1.34 诊断补丁 [CI 正在运行](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46400062564)。
- 用户实测仍未通过真实 EME/CENC 播放；测试站实际部署 SHA 需独立确认。

## 混合模式路线 A 验证流程

1. 在独立 HTTPS 测试站主页打开「⚙ 设置」，将「受保护 CENC 视频模式」切换到「路线 A · 原生 EME，视频正文直连（实验）」。
2. 使用同一部受保护剧集检查 DEBUG 的 `playback.cenc.eme-direct.start/configured/encrypted/media-opened/media-open-failed/cors-probe`；事件只记录上游 Host、集数和模式，不记录完整签名 URL 或内容密钥。
3. 浏览器 Network 应显示：API/播放信息走测试站同源 `/api/v1/*`，视频的 Range/正文请求直接到上游媒体 Host，而不是 `/api/v1/media/:token`；检查播放信息响应带 `Cache-Control: no-store`。
4. 验证连续播放、切集、暂停/恢复、拖动进度、锁屏/全屏与画质切换。目标设备必须支持 EME ClearKey、对应 CENC 与视频编码。
5. 出错时检查 `player.cenc.eme.*`、`player.media.waiting/stalled/error` 和播放器错误码。路线 A 不静默切回兼容模式；比较时需手动切回兼容模式，并使用同一剧集、同一设备记录差异。
6. 路线 A 通过真实设备验证后，再单独推进路线 B（本地 Range/WASM CENC）。本版本没有声称路线 B 已实现。

## 混合模式验证流程

1. 打开独立 HTTPS 测试站主页。
2. 使用发现、搜索、排行榜/新剧、详情和分集，确认应用调用的是同站 /api/v1/*。
3. 播放普通非保护流，检查 HTMLVideoElement 是否直接请求上游媒体。
4. 播放 CENC 受保护流，检查媒体地址是否经 /api/v1/media/ 返回，响应是否带正确的 206、Content-Range、Accept-Ranges 和 video/mp4。
5. 在 DEBUG 刷新边缘日志/复制诊断包，核对 SDK 请求、播放模型、媒体 Range、CENC layout、decrypt、stream 与播放器状态。
6. 若视频失败，用事件阶段区分 MEDIA_SECRET_REQUIRED、媒体 Range 上游错误、CENC layout/decrypt 和浏览器 codec 等原因，不能将全部归为“播放失败”。

## 全直连验证流程

1. 从主页打开 DEBUG，选择全直连试验，进入 /direct.html。
2. 打开 DEBUG。默认 credentials=include，先记录一次“加载推荐”的设备注册结果。
3. 若失败，在 DEBUG 的“跨域 Cookie 凭据”选项中切到 omit，点击“应用并重试推荐”。它会重建 SDK client 并重新请求；omit 不发送或接收跨域 Cookie，但不会免除 OPTIONS 预检。
4. 对首次设备注册，查看 transport.request/transport.error：method、target host/path、query key 名、请求头名称、body 字节数、credentialsMode、耗时、errorName/errorMessage。若浏览器返回了可读 response，还应查看 status、Content-Type、Content-Range 和 Access-Control-Allow-*。
5. 如果 include 失败而 omit 成功，怀疑上游的凭据 CORS 配置与 include 模式不匹配，仍需保存 Network 证据确认。如果两种模式都 TypeError: Failed to fetch，记录为“浏览器 Fetch 未拿到脚本可读 Response”，在 DevTools Network 检查 OPTIONS、Allow-Origin/Methods/Headers、TLS/DNS/连接；在没有证据前不能直接认定 CORS。
6. 若设备注册通过，再看 discover/search/detail/episode/playback 每个 SDK 方法的 start/success/failed 阶段。
7. 播放时观察媒体 loadstart、loadedmetadata、canplay、playing、waiting、stalled、error、encrypted，以及 video readyState/networkState/尺寸/错误码。全直连 CENC 依赖浏览器 EME ClearKey，不等于 CF 渐进解密方案。
8. 复制全直连 DEBUG 包与混合模式 DEBUG 包对照。不要以一个模式失败就自动切回另一个模式，避免掩盖失败阶段。

## DEBUG 字段与限制

全直连事件记录目标 host/path 和 query 参数名称，不记录 query 参数值、Cookie 值、完整签名 URL、签名头或内容密钥；记录已暴露的 CORS/Range/内容类型头、HTTP 状态、请求/响应耗时、浏览器错误名和错误文本。浏览器无法读取的预检响应不会显示虚构的状态/头。

混合模式的前端日志与 CF edge trace 记录 API/上游、Go/WASM、图片、预取、媒体会话、Range、CENC 和播放器状态。两种 DEBUG 的覆盖不同，诊断包需注明连接模式。

## v0.1.29 已通过的自动化结果

GitHub Actions Run #41（commit `ec70c23410d69a2b42fa325a6aeab98a9f9461cd`）Linux/Windows 均通过。Pages/Workers runtime smoke 验证多集预取入口返回 HTTP 410 / `PREFETCH_DISABLED`。这只证明本地 Wrangler 运行时和代码契约，不证明外部 Pages 测试站或真实浏览器上游请求。

## v0.1.30 播放设置验收

混合模式主页顶部「⚙ 设置」有三个独立控件：CF 后台预解析 0–6 集、CF 后台整段 CENC 媒体预热 0–3 集、浏览器隐藏 video 预加载 0–2 集。配置保存在当前浏览器 localStorage。首次推荐值为 Android/iOS 2/1/0、桌面 3/1/1。

验收建议：先在每台设备保持推荐值播放同一剧集，观察 DEBUG 的 `playback.edge.prefetch.start/ready`、`playback.browser.preload.start/ready`、`media.edge-cache.ready` 和播放器 waiting/stalled；之后每轮只调整一个参数。设置为 edge 0 应返回空预取结果且不调用上游 SDK；media warm 0 应没有 `media.edge-cache.ready`；browser 0 应没有 `playback.browser.preload.start`。Safari/iOS 可能忽略 preload 提示，不能用设置值推断完整下载成功。

## v0.1.30 自动化结果

GitHub Actions Run #43（commit `484cb776a14d71a4cade912aeb42458fb430feb3`）Linux/Windows 均通过，含预解析配置 helper 单测、Pages Functions 和 Workers 运行时预取=0 smoke。它验证代码契约，不代表 Pages 线上已部署或真实播放已通过。

## 自动化和真实验收边界

- npm test：构建并测试 SDK、Pages/Workers handler、媒体会话、图片代理、浏览器 transport/DEBUG 契约。
- GitHub Actions：Pages Functions bundle 与本地 runtime smoke、Workers dry-run 与本地 runtime smoke。
- 自动测试不访问真实上游注册，不证明目标浏览器 CORS、真实媒体 Range、CENC 解码、seek 或连续播放。
- 真实验收必须独立 HTTPS 测试站进行，并记录 Git commit SHA、测试域名、浏览器/系统版本、日期和具体失败事件。
- 未经用户明确授权，不修改生产仓库、生产 Pages、域名、Worker route 或用户流量。
