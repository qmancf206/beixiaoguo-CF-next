# 贝小果 Next 架构：混合播放路线、全直连实验与动态播放设置

## 混合模式的两条受保护媒体路线

### 兼容模式（主页默认）

`public/assets/app.js` 调用同站 `/api/v1/*`。Cloudflare Pages Functions/Worker 处理匿名 API、SDK profile、播放模型、图片与 DEBUG。普通非受保护媒体尽量由浏览器直连；受保护 CENC 媒体使用会话 token，通过 CF Range 读取和 AES-CTR 解密。该路线保留为默认兼容基线。

### 路线 A：原生 EME、媒体正文直连（显式实验）

用户可在主页「⚙ 设置」里切换受保护 CENC 的播放方式。匿名 API 与播放信息仍由同站 CF API 获取；播放信息响应使用 `Cache-Control: no-store` 与 `Referrer-Policy: no-referrer`，短时上游地址和 ClearKey 只交给当前页面运行时。浏览器通过原生 HTMLVideoElement + EME ClearKey 直接向上游媒体主机请求正文，不走 `/api/v1/media/*`，不经 CF 中转视频流。

路线 A 需要上游允许浏览器通过 CORS 读取媒体且目标浏览器支持 EME ClearKey、对应 CENC 格式和视频编码。v0.1.36 在 EME access 前记录每个候选 MIME 的 video.canPlayType() 和 MediaSource.isTypeSupported() 结果，并标明候选来自显式 RFC 6381 token、别名映射或默认 baseline；ByteVC1 映射出的 HEVC profile/level 在源文件 hvcC 未解析前不能视为已证实。`requestMediaKeySystemAccess` 必须声明非空音视频能力；实现根据所选 stream codec 传入 `videoCapabilities` / `audioCapabilities`，识别 RFC 6381 codec 字符串及 H.264、HEVC/ByteVC1、AV1、VP9、AAC 常见别名。未知 codec 的 H.264/AAC 默认项只是一项协商基线，不表示真实流一定采用该编码。配置 EME/URL 并不表示媒体已经打开；只有 `media-opened`（loadedmetadata）才算打开成功。`MEDIA_ERR_SRC_NOT_SUPPORTED` / code 4 会产生 `media-open-failed`，随后只执行一次最多 64 KiB 的 Range/MP4 前缀探测。DEBUG 以字符串输出 top-level box 顺序、box size 与 codec marker；探测只保留有界样本摘要并取消响应体，不下载整段视频。失败不会自动回退兼容模式；ClearKey 不写入 DEBUG、localStorage、观看历史或服务器日志。路线 A 不执行 CF 整段媒体预热，并跳过浏览器隐藏 video 预加载。

### 全直连实验（/direct.html）

页面加载本地 Go/WASM openhongguo SDK，通过浏览器 Fetch 直接请求匿名注册/API，再直接请求媒体 CDN 并尝试原生 EME ClearKey。这条路径不经过 Next API handler；注册预检失败会阻止后续推荐读取。DEBUG 记录 transport 和底层错误。credentials 默认 include，可切换 omit 做跨域 Cookie 凭据对照；omit 不消除 OPTIONS 预检。

## 动态播放缓存设置（v0.1.32）

主页顶部「⚙ 设置」控制三种不同的工作，不是一个含糊的缓存开关：

1. CF 后台预解析：`edgePrefetchCount`，最多 6 集，只解析播放模型和播放地址，不拉整段媒体。
2. CF 后台整段媒体预热：`mediaWarmCount`，最多 3 集，仅对受保护 CENC 视频执行 HEAD/GET、解密后写入边缘 Cache API；超过 32 MiB 的视频仍按既有逻辑跳过。
3. 浏览器后台预加载：`browserPreloadCount`，最多 2 集，通过隐藏 HTMLVideoElement 提示浏览器预取媒体。Safari/iOS 可以忽略此提示，不保证完整下载。

`mediaMode` 与预解析/预热/预加载设置一并保存在当前浏览器 localStorage，默认值为 `edge`。Android/iOS 初始建议 2/1/0，桌面 3/1/1（预解析/媒体预热/浏览器预加载）；路线 A 会将实际 CF 媒体预热数量归零。不同浏览器或独立安装态 PWA 可能使用独立站点存储，不在 CF 端同步。

前端把解析和媒体预热数量发送给 `/api/v1/prefetch`。服务端 `functions/playback-prefetch-options.js` 验证/去重 ID 并执行 6/3 集硬上限。解析数为0时返回空结果，不调用 SDK；媒体预热数为0时不调用 CENC 全段缓存预热；普通非保护流不做整段媒体预热。设置修改会重新生成后续预取任务；已经发出的请求不能强制取消，旧结果会因 generation 不匹配而被忽略。

## 数据与匿名

本站不提供账号或密码，不建立持久用户数据库。收藏/历史放 localStorage；全直连 SDK profile 放 IndexedDB。混合模式运行所需短期状态存在 CF runtime 内存，不写 KV/D1。

## DEBUG 路径

- 混合模式：前端日志 + 每请求 X-BXG trace + /api/v1/debug/logs；包括上游请求、WASM、图片、播放模型、解析预取、边缘 CENC 缓存、媒体 Range/解密、播放器状态。诊断包会附带当前播放设置。
- 全直连：浏览器本地事件流，记录 Fetch request/response/error、credentials、可见 CORS/Range 头、profile、SDK 和播放状态；底层 Fetch 错误会附带到 SDK 异常。

## 验证边界

CI Pages/Workers smoke 验证本地 Wrangler 的 bundle、WASM 初始化、handler 和预取配置；不会访问真实上游注册，也不验证目标 iPhone/Android/桌面浏览器媒体解码或真实 CF Pages 部署。真实播放须在独立 HTTPS 测试站验证，生产流量不随测试自动变更。
