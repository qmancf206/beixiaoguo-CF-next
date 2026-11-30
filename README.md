# 贝小果 Next：匿名客户端直连分级实验

贝小果 Next 是匿名浏览器客户端实验线，目标是比较不同程度的用户直连，在保持可用性的同时找到可行路径。

## 当前版本 v0.1.36

Edge 158 与 Firefox 161 对 v0.1.35 的实测发现：上游播放模型报告 codec 为 bytevc1，MP4 有界样本包含 hvc1 及 encv/sinf/schm/tenc 等加密轨道标记，表现与受保护 HEVC MP4 相符。但 64 KiB 样本没有覆盖完整 moov/hvcC，不能认定猜测的 hvc1.1.6.L93.B0 profile/level 一定与源文件匹配。

Edge 同一报告里有尝试在 EME 能力协商阶段 NotSupportedError，也有尝试通过 EME 初始化后在媒体解析阶段 Format error；Firefox 的显式 HEVC/AAC EME 候选返回 NotSupportedError。v0.1.36 增加具体 MIME 的 canPlayType 与 MediaSource.isTypeSupported 诊断，目标是定位系统能力或 codec 协商边界，尚未证明已修复播放。

v0.1.35 的代码 CI Run #67 与文档更新 Run #68 已通过。v0.1.36 的 Run #69 因测试断言失败；Run #71 修正 MIME 断言后又发现旧的 direct-app 版本断言仍写 0.1.35。当前提交已同步更新这个断言及交接文档，Run #72 待验证；测试站最新实际日志来自 v0.1.35。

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
