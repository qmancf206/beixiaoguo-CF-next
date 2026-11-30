# 贝小果 Next 当前交接状态

## 当前阶段：v0.1.32 — CENC 路线 A 的媒体打开 / CORS 诊断

- 开发仓库：`xiaobei206/beixiaoguo-CF-next`，本轮起点 `cefdabe7c375366b2bd9dae7e6f174541d3a65de`；生产参考仓库仅作只读对照。
- 主页「⚙ 设置」增加受保护 CENC 视频模式选择：默认兼容模式保留 CF Range 解密；实验路线 A 仍由 CF 获取播放模型，但浏览器使用原生 EME ClearKey 直接访问上游视频正文。
- Route A 的播放/预解析响应设置 `Cache-Control: no-store` 与 `Referrer-Policy: no-referrer`；ClearKey 和短时 URL 不写入诊断日志、localStorage 或观看历史。路线 A 不要求 `BXG_MEDIA_SECRET` 创建 CF 媒体会话，也不执行 CF 整段媒体预热/隐藏 video 预加载。
- Route A 显式 opt-in，失败不静默回退；全直连 `/direct.html` 和独立 transport DEBUG 保留。路线 B（本地 Range/WASM CENC）还没有实现，待 A 在真实设备上通过连续播放、切集和 seek 验证后推进。
- 用户的 Firefox 161 实测：API 与预解析均返回 200，媒体 host 为 `v3-reading-video.qznovelvod.com`；播放器进入 waiting 后报 `MEDIA_ERR_SRC_NOT_SUPPORTED` / code 4 / `Failed to open media`，失败前没有观测到 EME `encrypted` initData 事件。当前结论是上游 CORS/网络或媒体格式兼容性需区分，尚不能只凭 code 4 判定根因。
- v0.1.32 加入 `configured` / `encrypted` / `media-opened` / `media-open-failed` 阶段事件，并在错误码 4 后执行一次 `Range: bytes=0-0` 的 CORS 探测；收到响应头后立刻取消正文读取。探测只记录 host、状态、Content-Type、Range 是否生效和泛化错误类别，不记录签名 URL。
- 最新代码/测试提交 `64feb521ccbbc9c3ba03e41d9f7df6ad835860d5` 的 GitHub Actions [Run #57](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46393712263) 已全部通过：Windows npm test、静态检查、Pages Functions 与 Workers 构建及两边运行时 smoke。较早 Run #54–#56 的失败来自未同步的测试断言；已修正，最新 Run 全绿。
- 自动化通过不等于真实 EME/CENC 播放已成功。Firefox 161 的上游媒体 CORS/网络/格式原因尚待 0.1.32 实测，新的 `cors-probe` 结果尚未采集；连续播放、切集/seek 和新版本测试站部署状态也需独立确认。生产仓库 `xiaobei206/beixiaoguo-CF`、生产 Pages/DNS/Worker route 未修改。
- 下一步：在独立测试站确认确实加载 0.1.32，再复测路线 A；失败后查看 `playback.cenc.eme-direct.media-open-failed` 与 `cors-probe`。全直连 device_register Fetch 失败继续独立排查。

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
