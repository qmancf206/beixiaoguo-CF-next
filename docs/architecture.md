# 贝小果 Next 架构：混合基线、全直连实验与动态播放设置

## 两种连接等级

### 混合模式（主页，默认基线）

`public/assets/app.js` 调用同站 `/api/v1/*`。Cloudflare Pages Functions/独立 Workers 共用 `functions/api/v1/[[path]].js` 和 `worker.js` 处理匿名 API、SDK profile、播放模型、图片和 DEBUG。普通非受保护媒体尽量由浏览器直连；受保护 CENC 媒体使用会话 token，通过 CF Range 读取与 AES-CTR 解密。

### 全直连实验（/direct.html）

页面加载本地 Go/WASM openhongguo SDK，通过浏览器 Fetch 直接请求匿名注册/API，再直接请求媒体 CDN 并尝试原生 EME ClearKey。这条路径不经过 Next API handler；注册预检失败会阻止后续推荐读取。DEBUG 记录 transport 和底层错误。credentials 默认 include，可切换 omit 做跨域 Cookie 凭据对照；omit 不消除 OPTIONS 预检。

## 动态播放缓存设置（v0.1.30）

主页顶部「⚙ 设置」控制三种不同的工作，不是一个含糊的缓存开关：

1. CF 后台预解析：`edgePrefetchCount`，最多 6 集，只解析播放模型和播放地址，不拉整段媒体。
2. CF 后台整段媒体预热：`mediaWarmCount`，最多 3 集，仅对受保护 CENC 视频执行 HEAD/GET、解密后写入边缘 Cache API；超过 32 MiB 的视频仍按既有逻辑跳过。
3. 浏览器后台预加载：`browserPreloadCount`，最多 2 集，通过隐藏 HTMLVideoElement 提示浏览器预取媒体。Safari/iOS 可以忽略此提示，不保证完整下载。

配置存在当前浏览器的 localStorage，按 UA/触摸能力选择首次推荐值：Android/iOS 2/1/0，桌面 3/1/1（预解析/媒体预热/浏览器预加载）。不同浏览器或独立安装态 PWA 可能使用独立站点存储，不在 CF 端同步。

前端把解析和媒体预热数量发送给 `/api/v1/prefetch`。服务端 `functions/playback-prefetch-options.js` 验证/去重 ID 并执行 6/3 集硬上限。解析数为0时返回空结果，不调用 SDK；媒体预热数为0时不调用 CENC 全段缓存预热；普通非保护流不做整段媒体预热。设置修改会重新生成后续预取任务；已经发出的请求不能强制取消，旧结果会因 generation 不匹配而被忽略。

## 数据与匿名

本站不提供账号或密码，不建立持久用户数据库。收藏/历史放 localStorage；全直连 SDK profile 放 IndexedDB。混合模式运行所需短期状态存在 CF runtime 内存，不写 KV/D1。

## DEBUG 路径

- 混合模式：前端日志 + 每请求 X-BXG trace + /api/v1/debug/logs；包括上游请求、WASM、图片、播放模型、解析预取、边缘 CENC 缓存、媒体 Range/解密、播放器状态。诊断包会附带当前播放设置。
- 全直连：浏览器本地事件流，记录 Fetch request/response/error、credentials、可见 CORS/Range 头、profile、SDK 和播放状态；底层 Fetch 错误会附带到 SDK 异常。

## 验证边界

CI Pages/Workers smoke 验证本地 Wrangler 的 bundle、WASM 初始化、handler 和预取配置；不会访问真实上游注册，也不验证目标 iPhone/Android/桌面浏览器媒体解码或真实 CF Pages 部署。真实播放须在独立 HTTPS 测试站验证，生产流量不随测试自动变更。
