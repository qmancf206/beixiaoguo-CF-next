# 贝小果 Next 当前交接状态

## 当前阶段：v0.1.34 — Edge EME 初始化阶段诊断与 MP4 有界采样

- 开发仓库：`xiaobei206/beixiaoguo-CF-next`，本轮起点 `cefdabe7c375366b2bd9dae7e6f174541d3a65de`；生产参考仓库仅作只读对照。
- 主页「⚙ 设置」增加受保护 CENC 视频模式选择：默认兼容模式保留 CF Range 解密；实验路线 A 仍由 CF 获取播放模型，但浏览器使用原生 EME ClearKey 直接访问上游视频正文。
- Route A 的播放/预解析响应设置 `Cache-Control: no-store` 与 `Referrer-Policy: no-referrer`；ClearKey 和短时 URL 不写入诊断日志、localStorage 或观看历史。路线 A 不要求 `BXG_MEDIA_SECRET` 创建 CF 媒体会话，也不执行 CF 整段媒体预热/隐藏 video 预加载。
- Route A 显式 opt-in，失败不静默回退；全直连 `/direct.html` 和独立 transport DEBUG 保留。路线 B（本地 Range/WASM CENC）还没有实现，待 A 在真实设备上通过连续播放、切集和 seek 验证后推进。
- 用户在 Firefox 161 / Windows 对 v0.1.31 的实测：API 与预解析均返回 200，媒体 Host 为 `v3-reading-video.qznovelvod.com`；播放器在没有 `encrypted` initData、没有 `loadedmetadata` 时就报媒体错误 code 4。
- 用户实测 v0.1.32：第 3–6 集单字节 Range 探测均返回 HTTP 403、`Content-Type: video/mp4`、Range 未生效；此前没有 `encrypted` / `loadedmetadata`。
- v0.1.32 加入 `configured` / `encrypted` / `media-opened` / `media-open-failed` 阶段事件，并在错误码 4 后执行一次 `Range: bytes=0-0` 探测；收到响应头后立刻取消正文读取。
- v0.1.33 对原生 video 请求与 Fetch 探测显式设置 `referrerPolicy=no-referrer`；用户 Firefox 161 实测探测从 403 恢复至 206、Range 生效，但原生 `<video>` 仍未出现 `encrypted` / `loadedmetadata`，最终报 code 4。
- v0.1.34 将 EME 初始化拆分为 `requestMediaKeySystemAccess`、`createMediaKeys`、`setMediaKeys`、`assign-media-source` 和 `initial-play` 阶段，逐项记录 started/completed；异常记录阶段名与异常类型。code 4 时另以 `Range: bytes=0-65535` 最多采样 64 KiB，只输出 MP4/ISO-BMFF box 摘要，不记录样本或签名 URL。
- v0.1.32 的 [Run #57](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46393712263) 和 v0.1.33 的 [Run #46397664623](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46397664623) 已通过。v0.1.34 新诊断提交 `fcf77263657880a18d7859e70ea747099416eade` 的 [CI](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46400062564) 正在运行；测试站仍需确认是否已部署该版本。
- 自动化通过不等于真实 EME/CENC 播放已成功。Firefox 已恢复 Range 访问但 native video 不打开；Edge 的 EME 初始化阶段此前没有被记录。v0.1.34 将先区分 Key System 协商、MediaKeys 创建/绑定以及媒体源读取。MP4/codec/track 与 EME 初始化根因仍未确认。生产仓库 `xiaobei206/beixiaoguo-CF`、生产 Pages/DNS/Worker route 未修改。
- 下一步：确认 v0.1.34 CI 与测试站版本后在 Edge 158 复测，查看 `playback.cenc.eme-direct.init-stage` / `init-error`，重点找最后一个 started 阶段。如果到 `assign-media-source` 后才失败，则查看有界 probe 的 `firstBoxType`、`majorBrand`、`topLevelBoxTypes`、`boxMarkersSeen` 与 `contentRange`。默认 CF/WASM Range 解密模式继续保留，不宣称路线 A 已可用。

## 历史交接记录：v0.1.30 — 每设备播放缓存设置与 CF 预热参数动态化

本节为当前有效状态；下方 v0.1.29 及更早的内容是历史记录。

### 本轮实现
- 功能提交：`c97eff1ae2c1d7981c74999ae9f44df702e9b223`：主页顶部新增「⚙ 设置」，分别控制 CF 后台预解析、CF 后台整段 CENC 媒体预热、浏览器隐藏 video 预加载。
- 后端提交：`7f22f26d1cb4c4e8467a10689f565765ab38c32a`：恢复 `/api/v1/prefetch` 的可配置工作流；新 helper `functions/playback-prefetch-options.js` 清理/去重 episode IDs，预解析最多 6 集，媒体预热最多 3 集，媒体预热数量不会超过被解析集数。
- 测试提交：`5c33e23ba9dcbc75aa6547dab1977cdba11a033f`：增加 helper 单元测试、静态检查和 Pages/Workers runtime smoke；设置为 0 时，两个本地运行时均验证接口返回空结果、不做 SDK 上游解析。
- 静态断言修正：`673494e6fefb1e2d3a286a4285dc555a5c3cda0b`。
- 测试路径修正：`484cb776a14d71a4cade912aeb42458fb430feb3`。

### 设置语义
- 保存位置：当前站点、当前浏览器 profile 的 localStorage。不是 CF 全局设置，不在设备之间同步；同一物理设备的 Safari、安装态 PWA、其他浏览器也可能有各自独立的站点存储。
- 自动识别类别：iOS/iPadOS（包含有触摸的 iPad 桌面 UA）、Android、Desktop。
- 首次默认值：Android/iOS 解析 2 集、媒体预热 1 集、浏览器预加载 0 集；Desktop 解析 3 集、媒体预热 1 集、浏览器预加载 1 集。
- 服务端硬上限：解析 6 集，媒体预热 3 集；媒体预热只针对受保护 CENC 流，原有 32 MiB 每媒体限制继续生效。
- 解析数为 0 时服务端直接回空结果，不会调用 `resolvePlayback` 或边缘媒体预热。媒体预热为 0 时只解析播放模型，不拉取整段媒体。浏览器预加载为 0 时不会创建隐藏 video。
- 保存会立即对当前播放后续任务生效；已发出的请求不能强制中断，设置更改后的旧解析结果不会覆盖新 generation 的配置。已有当前集继续播放。
- Safari/iOS 可能忽略隐藏 video 的 `preload=auto` 提示；浏览器预加载数量不是完整下载的保证。

### 关键代码位置
- 前端持久化、默认值、设备识别与运行时调度：`public/assets/app.js`
- 设置对话框：`public/index.html`
- 设置样式：`public/assets/app.css`
- 后端设置归一化/上限：`functions/playback-prefetch-options.js`
- 后端解析与 CENC 媒体预热：`functions/api/v1/[[path]].js`
- 单测：`tests/playback-prefetch-options.test.mjs`
- Pages/Workers 本地运行时验证：`scripts/smoke-pages-runtime.mjs`、`scripts/smoke-worker-runtime.mjs`

### CI 与部署证据
- GitHub Actions Run #43：**成功**，commit `484cb776a14d71a4cade912aeb42458fb430feb3`。Linux build-and-smoke、Windows npm test 均通过；包含 Pages/Workers bundle/runtime smoke。链接：[Run #43](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46360765971)。
- Run #43 确认静态/SDK 测试、服务端设置限幅、Pages/Workers 构建和运行时 smoke 全部成功。
- 当前测试站是否已部署到 v0.1.30 尚未确认；CI 通过不是 Pages 部署或真实浏览器播放测试的证据。
- 生产仓库 `xiaobei206/beixiaoguo-CF`、生产 Pages/DNS/域名、正式 Worker route 未修改。

### 下一步真实验收
1. 确认独立测试站页脚/资源缓存版本为 0.1.30。
2. Android：默认预解析 2/媒体预热 1/浏览器 0，测试连续播放并观察 DEBUG 的 `playback.edge.prefetch.start/ready` 和 `media.edge-cache.ready`。
3. iPhone/iPad：先用默认设置。若继续出现几集后失败，把 CF 解析设为 1、媒体预热 0、浏览器 0；检查是否仍有上游/会话错误。Safari 隐藏预加载是 best-effort。
4. Desktop：默认预解析 3/媒体预热 1/浏览器 1；若卡顿，先浏览器预加载改 0、媒体预热改 0，保留解析 2–3 进行比较。
5. 比较时每次只改一个维度，并将 DEBUG 诊断包与设备/浏览器版本一起留存。
