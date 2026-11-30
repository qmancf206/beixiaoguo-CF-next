# 贝小果 Next：匿名客户端直连分级实验

贝小果 Next（xiaobei206/beixiaoguo-CF-next）是从既有贝小果 CF 应用中分离出来的匿名浏览器客户端实验线。它保留完整的发现、搜索、短剧详情、分集、收藏/历史、播放设置与 DEBUG，重点比较不同程度的浏览器直连，同时保留现有 CF 兼容播放作为基线。它不是生产仓库，也不是单纯的 CORS 检测页。

## 当前版本与判断（v0.1.36）

- v0.1.36 应用代码基线提交：40d198fbe58c0e828904b35a7fb78b337a7442be；A/B 文档汇总提交 1253482c5225de5c98d7f3719f77ea1106640768 的 [GitHub Actions CI Run #73 已成功](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46429653963)。
- 用户最新在独立测试域 beixiaoguo-cf-next-test.pages.dev 实测 v0.1.36：Firefox 161 对映射得到的 HEVC/AAC ClearKey EME 配置在 requestMediaKeySystemAccess 报 NotSupportedError；同一日志中 video.canPlayType() 对候选返回 probably，MediaSource.isTypeSupported() 返回 true。
- Edge 158 的 v0.1.36 日志中，HEVC/AAC 候选能力检查也显示支持，且部分播放尝试通过 EME 初始化、MediaKeys 绑定和媒体源赋值；收集到的日志窗口仍只显示 waiting、readyState=0、duration=null，尚没有足够证据证明进入 loadedmetadata / playing。
- 所以路线 A 还未证实能播，但问题范围正在缩小。普通 MIME 能力检查通过，不等于 EME 接受配置，更不等于真实媒体成功解码。
- 路线 B 的概念是浏览器 Fetch 直接读取上游 Range，并在浏览器中以自有 CENC WASM 解密；其浏览器播放交付管线尚未完成。项目已有 Go CENC 布局解析与 AES-CTR 实现，可供复用/移植评估，但不能把现有 WASM 初始化或 ping 当成真实播放验收。
- A/B 定义、实测细节与提交给 AI Studio 的独立技术评审问题见 [AI Studio 技术评审资料](docs/AI-STUDIO-REVIEW-CN.md)。

## 当前播放架构

| 模式 | 媒体正文路径 | 解密责任方 | 状态 |
|---|---|---|---|
| 默认兼容模式 | 浏览器 → CF Range/媒体会话 | CF 端 CENC/WASM | 保留的现有基线 |
| 路线 A（显式实验） | 浏览器原生 video → 上游媒体 CDN | 浏览器 EME ClearKey | 已实现诊断；真实跨浏览器播放未通过验收 |
| 路线 B（规划/原型评估） | 浏览器 Fetch Range → 本地解密 → 播放器交付 | 浏览器自有 CENC WASM | 完整 Range/MSE/seek/cancel 管线尚未实现或验收 |
| 全直连 /direct.html | 浏览器 Go/WASM SDK → 上游 API/CDN | 当前受保护流尝试原生 EME | 独立实验，不能与混合路线 A/B 混为一谈 |

## 当前开发重点

优先完成 A/B 技术判断而不是继续盲目修改：针对 Firefox 的 EME 拒绝拆分测试具体 key system 与各个 codec candidate；针对 Edge 补齐媒体请求、首批数据、事件与错误阶段；评估 B 的最小可证伪原型。生产仓库 xiaobei206/beixiaoguo-CF、正式 Pages/DNS/Worker routes 和用户流量保持只读/不变，除非用户明确授权。

## 播放与缓存设置

主页顶部的 **⚙ 设置** 打开播放设置页。三个维度独立控制，配置保存在当前浏览器 localStorage，不写入 CF 数据库，不同设备、浏览器配置可以独立调整。

| 设置 | 含义 | 可选范围 | 首次推荐 |
|---|---|---:|---|
| CF 后台预解析 | 提前解析后续分集播放地址，不下载完整视频 | 0–6 集 | 手机 2 / 电脑 3 |
| CF 后台整段媒体预热 | 对后续受保护 CENC 媒体下载、解密并写入边缘缓存 | 0–3 集 | 1 集 |
| 浏览器后台预加载 | 创建隐藏 video，提示浏览器提前缓冲后续媒体 | 0–2 集 | 手机 0 / 电脑 1 |

CF 后台解析数量和媒体预热数量会随每次 `/api/v1/prefetch` 请求传给服务端；服务端再做 6 集/3 集的硬上限。预解析设为 0 时，接口直接返回空结果，不调用上游 SDK。媒体预热只处理受保护的 CENC 项，且原有 32 MiB 单媒体大小上限仍生效；非 CENC 普通流不会因为媒体预热设置而整段下载。边缘缓存命中、预热跳过和失败结果都会出现在 DEBUG。

修改设置后会保存并立即影响当前播放的后续预取；已发出的网络任务不会被强制取消，正在进行的旧请求结果不会覆盖新配置。恢复推荐值会按当前识别到的设备类型重新计算。

**浏览器限制：** Safari/iOS 可能忽略隐藏 video 的 `preload=auto` 提示，因此“浏览器后台预加载 1 集”并不保证它真的下载或完整缓存一集。设置只控制客户端发起的预加载提示，不能绕过浏览器自身的内存、网络和媒体策略。

## 全直连的浏览器边界

openhongguo 设备注册请求使用二进制 Content-Type 和自定义协议头，会触发浏览器 CORS OPTIONS 预检。这些协议字段不能随意删除。全直连 DEBUG 可以在 `include` / `omit` 间对照；`omit` 不发送或接收跨域 Cookie，但不会免除 OPTIONS 预检。

`TypeError: Failed to fetch` 不能仅凭前端日志断定为 CORS。应在 DevTools Network 核对 OPTIONS、Allow-Origin/Methods/Headers，以及 DNS、TLS 和连接阶段。本项目不会使用 `no-cors`，也不会静默回退 CF 并把它描述成全直连成功。

## DEBUG、匿名与本地数据

混合模式 DEBUG 采集前端 API/媒体错误、Cloudflare 请求 trace、上游请求/响应、Go/WASM、播放器、CENC/Range 和边缘缓存事件，并在诊断包包含当前播放缓存设置。全直连 DEBUG 记录 Fetch 请求/响应、credentials 模式、浏览器可读的 CORS 头、WASM 和 EME/媒体状态；SDK 外层错误会附带底层 Fetch 错误（若本次调用确实发生 transport error）。

本站无账号登录、无自建用户数据库。收藏和历史保存在浏览器 localStorage；全直连 SDK 匿名设备档案在 IndexedDB。混合模式运行需要的 SDK/profile 状态只保存在 CF runtime 内存，不写 KV/D1。

## 自动化和部署边界

GitHub Actions Run #43（commit `484cb776a14d71a4cade912aeb42458fb430feb3`）已通过 Linux build-and-smoke 与 Windows npm test，包括设置服务端限幅测试、Pages Functions bundle/runtime smoke、Workers bundle/runtime smoke。见 [Run #43](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46360765971)。

CI 通过不代表独立 Pages 测试站已经部署，也不代表真实浏览器的 CORS、媒体下载或播放已经验收。部署版本需要单独确认后，再在 Android、iOS 和桌面浏览器上逐项测试。

生产仓库 `xiaobei206/beixiaoguo-CF`、生产域名、Pages 绑定和 Worker route 未经用户明确授权绝不修改。本轮只修改 Next 实验仓库。
