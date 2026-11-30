# 贝小果 Next 当前交接状态

## 当前阶段：v0.1.36 — HEVC/MIME 支持诊断

- 开发仓库：xiaobei206/beixiaoguo-CF-next；代码提交 3eefd457af1107788291faed46eb2c071ddc1d1f。生产参考仓库 xiaobei206/beixiaoguo-CF 保持只读。
- v0.1.35 代码 Run #67 与文档 Run #68 已通过。v0.1.36 Run #69 因 MIME 支持断言漏掉 codecs 包装失败；Run #71 修复该断言后，又发现 tests/browser-client.test.mjs 仍硬编码 direct-app 的缓存版本为 0.1.35。当前提交已改为 0.1.36，Run #72 待验证。
- Edge 158 / v0.1.35：上游 codec 为 bytevc1，候选为 hvc1.1.6.L93.B0、hev1.1.6.L93.B0 及 AAC。部分尝试 requestMediaKeySystemAccess 报 NotSupportedError；另一些通过 EME access、MediaKeys 创建/绑定、媒体源设置后，video 报 MEDIA_ELEMENT_ERROR: Format error；没有 encrypted 或 loadedmetadata。Range probe 返回 206，样本内见 hvc1、encv、sinf、schm、tenc。
- Firefox 161 / v0.1.35：显式 HEVC/AAC EME 候选返回 NotSupportedError。通用 video/mp4 的 canPlayType 不足以证明系统支持具体 HEVC 候选。
- MP4 样本中 ftyp 为 28 字节，moov 声明尺寸 174890–271022 字节，超过 64 KiB 采样范围；完整 hvcC profile/compatibility/level 未获取。ByteVC1 标签不能单独等同于真实的标准 HEVC 参数。
- v0.1.36 增加 playback.cenc.eme-direct.codec-support，在 EME access 前记录 video.canPlayType()、MediaSource.isTypeSupported() 和 capabilityBasis；media-open-failed 同样保留支持结果。不记录完整 URL、key 或媒体正文。
- 下一步：CI 全绿后部署独立测试站 v0.1.36；对同一集分别测试 Edge 和 Firefox。若 codec 结果 unsupported，则确认系统 HEVC 解码能力或使用确实存在的 H.264 画质；若报告支持而仍 Format error，则进一步解析 hvcC 并检查 DevTools Network 的原生 video 请求。
- 本轮未修改生产仓库、生产 Pages、DNS、Worker routes 或正式流量。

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
