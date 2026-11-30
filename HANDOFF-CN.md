# 贝小果 Next 当前交接状态

## 当前阶段：v0.1.35 — EME codec 能力协商与 MP4 诊断摘要修正

- 开发仓库：`xiaobei206/beixiaoguo-CF-next`，v0.1.35 功能提交：`0e763256f62c115bd469a8d8a9d277036abca641`，大小写修正提交：`0ac7d91d5a682f6d27e524da2dee3e1937454f3c`。生产参考仓库 `xiaobei206/beixiaoguo-CF` 只读。
- v0.1.34 最后修订提交 `51f847b0de5060c273bafdaa1df21aa3608567fa` 的 CI Run #64 已成功：[Run #64](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46400556038)。
- v0.1.35 Run #65/#66 的失败原因已明确：RFC 6381 codec token 被整体转小写，导致 `hvc1.1.6.L93.B0` 原样传递单测失败；现已改为仅对别名匹配使用小写副本，原始 codec token 保留大小写。最终代码提交 `0ac7d91d5a682f6d27e524da2dee3e1937454f3c` 的 [Run #67](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46405658488) 已全绿，Windows npm test 与 Linux build-and-smoke 均成功。测试站版本仍为 0.1.34，v0.1.35 部署尚未确认。
- 默认兼容 CENC 模式保持 CF Range/WASM 解密；路线 A 仍显式 opt-in，CF 获取播放信息，浏览器用原生 EME ClearKey 直连上游媒体；失败不自动回退。全直连 `/direct.html` 独立保留。路线 B 尚未实现，待 A 实机验证后再推进。
- Edge 158 / v0.1.34：在 `requestMediaKeySystemAccess` 阶段报 `NotSupportedError`，尚未创建 MediaKeys 或设置媒体源。核对源码后发现该版本只声明 `initDataTypes:["cenc"]` 和 `sessionTypes:["temporary"]`，缺少 `videoCapabilities` / `audioCapabilities`。Chromium 在两组能力都为空时会拒绝配置；这是 Edge 初始化失败的已定位原因。
- Firefox 161 / v0.1.34：`requestMediaKeySystemAccess`、`createMediaKeys`、`setMediaKeys`、`assign-media-source` 均完成；随后 video 报 code 4 `Failed to open media`，没有 `encrypted` initData、没有 `loadedmetadata`。第 3–6 集 Fetch probe 均 HTTP 206、`video/mp4`、`Content-Range: bytes 0-65535/<total>`，首 box `ftyp`、major brand `isom`。这只证明 Fetch Range 可读及前缀像 ISO-BMFF，不代表原生 video 请求成功或编码可解码。
- v0.1.35 修改：播放模型把当前选中 stream 的 `codec` 传到前端；ClearKey 配置声明非空音视频 MP4 capabilities，识别 RFC 6381 字符串及 H.264、HEVC/ByteVC1、AV1、VP9、AAC 常见别名；未知 codec 使用 H.264/AAC 保守协商基线。该基线不代表真实流的编码。新增 `playback.cenc.eme-direct.eme-config` 日志，不含 URL/key。
- MP4 64 KiB 前缀摘要现在以字符串形式返回 `topLevelBoxTypes`、`topLevelBoxes`、`boxMarkersSeen`、`codecMarkersSeen`，避免 DEBUG 丢弃数组；不保存样本正文、签名 URL 或密钥。
- 下一步确认独立测试站部署 v0.1.35；部署后 Edge 158 同集检查 EME config/阶段，Firefox 161 同集对照 MP4 box/codec 摘要及 native video 请求。Edge 158 同集测试检查 EME config 与阶段；Firefox 161 同集对照 MP4 box/codec 摘要及原生 video 事件。必要时查看 DevTools Network 里 video 元素实际请求的状态、Range、响应头与重定向。
- CI 不等于 Pages 部署或真实播放成功。生产仓库、生产 Pages、DNS、Worker routes 与正式流量本轮均未修改。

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
