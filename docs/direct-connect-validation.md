# 2026-12-08 当前验收状态：v0.1.54 P0 / Route B B1 尚未实现

- 当前 main 计划版本 v0.1.54；P0 变更包括服务端/浏览器 Route B Go WASM ready 后退出自愈、缓存键、画质预取隔离、DEBUG 换行和 Direct 发布副本。
- 新增 runtime observer 自动化回归；GitHub CI 需由本提交实际运行确认。
- Route B 仍只有 Range/CENC 预检；尚无 fMP4 Init Segment、GOP Media Segment、SourceBuffer append 或真实出画有声证明。
- B1 固定设计为双 SourceBuffer、signed trun version 1 composition offsets、显式随机访问 flags、elst/roll 保真和 DPB-aware HEVC 内存归一化。AAC priming 必须以真实解码/时间轴证据验收。
- 本轮不部署 Pages/Workers/独立测试站，不修改生产仓库、DNS、域名、Worker route 或正式用户流量。

# 客户端直连分级验证计划与结果表
## 2026-12-01 — Edge 158 Route A / Route B 预检基线

用户提供的 v0.1.44 edge://media-internals 播放器记录：
- 音频与视频轨 encryption scheme 都是 Unencrypted。
- kIsAudioDecryptingDemuxerStream=false、kIsVideoDecryptingDemuxerStream=false。
- kAudioDecoderName=FFmpegAudioDecoder；AAC 初始包报 timestamp=-46440、duration=23220、size=185、encrypted=0，随后 PIPELINE_ERROR_DECODE。
- 该证据强力支持当前普通 <video src> progressive MP4 路径没有进入需要的 CENC 解密管线。结论限定于本次 Edge 158 和对应媒体路径，不外推成所有浏览器的统一行为。

v0.1.45 手动路线 B 预检步骤：
1. 在主站播放设置中选择“路线 A · 原生 EME，视频正文直连（实验）”，打开同一受保护分集。
2. 打开主站 DEBUG，点击“路线 B · Range/WASM 预检”。
3. 查看 playback.cenc.route-b.range-probe、metadata、mse-capability、layout-opened 和 decrypt-window 事件。日志仅包含 host、阶段、状态、字节计数和布尔值，不包含签名 URL、ClearKey、KID 或媒体正文。
4. Range 限额：单次不超过 2 MiB、CENC 预检累计不超过 4 MiB、最多 32 次；metadata probe 的 moov 上限 2 MiB；最多检查 4 个 64 KiB mdat 窗口。

判读边界：
- RANGE_AND_CENC_LAYOUT_PASS_DECRYPT_WINDOW_TOUCHED 只表示浏览器 Range 可读、现有 Go/WASM 打开受保护 layout，且有限 mdat 窗口中有字节被改动；不证明明文正确、MSE append、出画/声音或连续播放。
- BLOCKED_DIRECT_RANGE_READ 表示受限 Range 读取条件未满足，可能与 CORS、网络、HTTP 状态或 Content-Range 暴露/匹配有关；不能把所有 Fetch 失败直接称作 CORS。
- 预检不改变默认兼容模式，不启动播放、不做全片下载，也不执行 Pages 部署；生产仓库保持只读。


## 当前结论（v0.1.37，自动化待最新 CI 确认）

路线 A 已补齐有界的完整 `moov`/真实 `hvcC` 诊断，并将 EME 配置拆为相互独立的 A1–A7 探针；原生媒体若 18 秒未出现 `loadedmetadata` 会输出状态快照。当前**仅证实代码与自动化诊断路径已提交**，不代表 Firefox 161 或 Edge 158 的 CENC 视频真实播放成功。

### v0.1.37 新增证据能力
- `assets/cenc-probe.js` / `public/assets/cenc-probe.js` 使用 CORS Range：首段最多 64 KiB，完整 `moov` 硬上限 2 MiB；支持在大 `mdat` 后定位 `moov` 与 64 位 largesize。不会下载整集或把媒体字节写入 DEBUG。
- 解析摘要包括 `hvcC` 得到的 RFC 6381 codec / profile / tier / level / bit depth，`frma`、`schm`、`tenc` 的保护标志和 IV 参数、`pssh` 数量/SystemID，以及常见 AAC `esds` codec。
- A1–A7 分别调用 `requestMediaKeySystemAccess`：AAC、H.264、mapped HEVC、真实 `hvcC` HEVC、显式 `encryptionScheme:cenc`、`keyids` 与真实音视频组合。未成功解析真实 codec 时，A4–A6 标记 skipped。
- 媒体元数据 Range 探测只要失败就保留旧路线 A codec 候选并继续尝试；这不是自动回退兼容模式。日志仅保留错误分类、状态码、Range 尺寸/offset、codec 摘要和 EME 结果，不记录完整 URL/query、Cookie、Key、KID 或媒体正文。
- 仍需真实测试站采集 DevTools Network 原生 video 请求、事件顺序和 Edge `edge://media-internals`。CI 仅证明其覆盖的测试与构建，不证明浏览器播放。路线 B fMP4/MSE 播放原型尚未实现。

### 当前仓库边界
- 实验仓库 `xiaobei206/beixiaoguo-CF-next`；生产参考 `xiaobei206/beixiaoguo-CF` 仅只读。
- 当前主线版本为 v0.1.37。最新提交 SHA 与 GitHub Actions 结果以 [main 分支](https://github.com/xiaobei206/beixiaoguo-CF-next/tree/main) 和 [Actions 工作流](https://github.com/xiaobei206/beixiaoguo-CF-next/actions) 实时页面为准。
- 本轮没有部署 Cloudflare Pages / Workers，没有更改生产仓库、DNS、域名绑定或用户流量。

## 历史记录：v0.1.36

默认受保护 CENC 播放仍走 CF Range/WASM 兼容模式；路线 A 是已实现的显式原生 EME 实验但未验收通过；路线 B 是浏览器本地 Fetch Range + 自有 CENC WASM 的候选架构，完整解密后媒体交付管线尚未完成；/direct.html 是另一个全直连 SDK 实验，不能与路线 A/B 混为一谈。

### 最新实测：Edge 158 与 Firefox 161 / v0.1.36

**Firefox 161（用户日志生成于 2026-11-30 12:50:10，episode 3、4）：**
- 播放模型/API、设备注册与上游响应均成功；上游 codec 标签为 bytevc1，来源数量为 1。
- playback.cenc.eme-direct.codec-support 记录 videoCanPlayType：hvc1 和 hev1 候选均为 probably；AAC 为 probably。videoMediaSourceSupport 中 hvc1/hev1 均为 true，AAC 为 true。
- 但对 episode 3 和 4，requestMediaKeySystemAccess 在启动后立即以 NotSupportedError 失败；因此该尝试还未创建/绑定 MediaKeys，也未进入后续原生媒体解析。
- 此现象说明常规 MIME/MSE 能力结果与 EME 配置协商结果不同，不能仅据此断定 Firefox 完全不支持 EME；可能是 ClearKey/配置/codec 候选或平台组合不被接受，需要拆分候选验证。

**Edge 158（用户日志生成于 2026-11-30 12:48:58，episode 4、5）：**
- hvc1/hev1 与 AAC 的 canPlayType 结果均为 probably，MSE support 均为 true。
- 部分尝试报告 EME access、createMediaKeys、setMediaKeys 与媒体源赋值阶段完成；随后日志出现 player.media.waiting，currentTime=0、duration=null、bufferedEnd=0、readyState=0。该采集窗口未出现可证明打开/开始播放的 loadedmetadata/playing 证据。
- 这份日志并不能证明 Edge 永久失败（采集窗口可能不够长），但也绝不能称为播放成功。需确认原生 video 实际 Range 请求、事件、错误和响应阶段。

**共同限制：**
- codec 来源是 capabilityBasis=mapped-alias；上游标签 bytevc1 被映射为 hvc1.1.6.L93.B0 / hev1.1.6.L93.B0 候选。该映射尚未通过完整 MP4 hvcC 元数据确认。
- 先前的 64 KiB Range probe 可见 ftyp、hvc1、encv、sinf、schm、tenc 等标记，单个样本的 moov 声明尺寸约 175–271 KiB，超过 64 KiB probe。不能仅靠该样本计算/证实实际 RFC 6381 profile/compatibility/level。
- HTTP 206 的 JS Range Fetch probe 不等于原生 video 元素实际成功请求或解码；可读 CORS 也不保证目标播放器的整个管线成功。

### 版本、代码与 CI

- 当前 main 起始提交：40d198fbe58c0e828904b35a7fb78b337a7442be，v0.1.36。
- [GitHub Actions CI Run #72 成功](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46416511900)：修正 codec support 单测和 direct-app 0.1.36 缓存版本断言后的构建/测试通过。
- 这轮 CI 成功不等于 A 实测播放成功；最新浏览器实测还没有证明任一受保护视频进入稳定播放。
- 用户最新日志来自 beixiaoguo-cf-next-test.pages.dev；这证明该测试会话加载了报告版本 0.1.36，但后续资源/CDN 缓存仍应以实际 DEBUG/Network 确认。本轮没有修改生产仓库、正式站点配置或正式流量。

### A/B 决策建议

不要继续盲目调整同一套 EME 参数，也不要因 A 受阻就宣布 B 失败。先获取独立评审（例如 AI Studio）后，做一次范围明确的对照：

1. A：同一剧集依次测试 org.w3.clearkey 的最小配置、video-only、audio-only、具体 hvc1/hev1 候选与完整音视频配置；不要用 canPlayType 代替 EME 协商结果。
2. A：Edge 通过 EME access 的尝试补齐原生 video Network 的 Range 请求、HTTP 状态/重定向、首个媒体事件、loadedmetadata 与完整错误阶段。
3. B：仅在技术评审认可的前提下做一个可回滚、范围受限的原型，目标是 browser Fetch Range → CENC WASM 解密 → MSE/合适的媒体交付 → 首个 loadedmetadata，不先承诺全功能播放器。
4. 先验证真实 MP4 hvcC / codec；如果源流编码实际超出该系统能力，改变解密位置不能解决解码问题。

## 混合模式路线 A 验证流程

1. 在独立 HTTPS 测试站主页打开「⚙ 设置」，将「受保护 CENC 视频模式」切换到「路线 A · 原生 EME，视频正文直连（实验）」。
2. 使用同一部受保护剧集检查 DEBUG 的 `playback.cenc.eme-direct.start/configured/encrypted/media-opened/media-open-failed/cors-probe`；事件只记录上游 Host、集数和模式，不记录完整签名 URL 或内容密钥。
3. 浏览器 Network 应显示：API/播放信息走测试站同源 `/api/v1/*`，视频的 Range/正文请求直接到上游媒体 Host，而不是 `/api/v1/media/:token`；检查播放信息响应带 `Cache-Control: no-store`。
4. 验证连续播放、切集、暂停/恢复、拖动进度、锁屏/全屏与画质切换。目标设备必须支持 EME ClearKey、对应 CENC 与视频编码。
5. 出错时检查 `player.cenc.eme.*`、`player.media.waiting/stalled/error` 和播放器错误码。路线 A 不静默切回兼容模式；比较时需手动切回兼容模式，并使用同一剧集、同一设备记录差异。
6. 当前 A 尚未完成真实播放验收。若 EME 配置拆分仍能明确定位阻塞，则按结果决定是否修复 A；若确认是目标浏览器/系统 EME 兼容边界，可先经技术评审做范围受限的 B 原型，而不必无限期等待 A 完整通过。B 的完整播放器管线仍未实现/验收。

## 路线 B 本地 Range/WASM CENC 验证方案（规划中，尚未验收）

**目标链路**：浏览器 Fetch 直接向上游请求密文 Range → 浏览器/WASM 解析 progressive MP4 的 CENC layout 并对对应 sample bytes 做 AES-CTR 解密 → 将结构正确的明文媒体交给原生解码器。CF 不代理视频正文，B 不依赖 EME ClearKey。

1. **重用范围**：检查 edge-cenc/cenc/layout.go 和其 Go 单测，明确哪些 MP4 box/layout/decrypt 能直接编译到 browser WASM、哪些依赖服务端 Fetch 回调或需改造；不要把“WASM 能启动/ping 成功”写成“B 已可播放”。
2. **跨域读取**：在浏览器端对真实上游媒体进行单次、有界的 Range Fetch，确认 JS 能读取状态、Content-Range 和实际正文。上游 CORS 失败时 B 的 Fetch 读取同样会受阻；不能使用 no-cors 规避。
3. **媒体交付方案评审**：优先评估 MSE/SourceBuffer 的合法初始化段与媒体段要求。当前目标是 progressive MP4；不能把任意范围字节当成可直接 append 的完整分段。评估是生成/规范化 fMP4 段，还是构造支持按 Range 返回解密后字节的受控本地媒体响应方案，以及每种方式的浏览器限制。
4. **正确性**：校验 moov、stsd、encv/enca、sinf/schm/tenc、样本表/偏移、IV、subsample encryption 与 AAC/HEVC 样本；等长元数据变换是否足够必须由当前实现和真实样本证明。
5. **生命周期**：支持拖动 seek、取消旧 Range 请求、切集/换清晰度时使旧任务失效、乱序网络返回、播放缓冲与内存上限；不下载整集 Blob 作为伪 Range 解法。
6. **最小验收**：先同一上游、同一集、同一浏览器验证读取区间、WASM 解密后的有限输出、原生播放器 loadedmetadata 与实际画面；再逐步增加连续播放/seek/切集，并分别验证 Edge/Chrome 与 Firefox。
7. **安全**：内容密钥仅留在当前页面内存，不写日志/持久存储；DEBUG 不导出完整签名 URL、明文/密文媒体片段或 key。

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
7. 播放时观察媒体 loadstart、loadedmetadata、canplay、playing、waiting、stalled、error、encrypted，以及 video readyState/networkState/尺寸/错误码。全直连 /direct.html 当前受保护流依赖浏览器 EME ClearKey；它不等于路线 B 的浏览器本地 CENC WASM 解密方案。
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
