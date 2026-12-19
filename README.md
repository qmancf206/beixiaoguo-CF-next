## 当前版本：v0.1.69（2026-12-19）

### 断点续播、播放偏好与 CENC/Route B 加固
- 主站保存观看集数和播放秒数，提供继续观看按钮；长剧每 30 集分页，画质/倍速记忆，自动连播可关闭。
- Route B 预热达到缓存上限后停止无进展 Range 循环；切集取消会传递到预检阶段，并区分 aborted 与失败。Route B 只尝试自身备用 CDN，不静默切回 CF 兼容模式。
- CENC/MP4 与 WASM 加固 IV、辅助数据计数/边界、sample/subsample 和 JS 数值检查；fMP4 HEVC 归一化对隔离副本执行。
- 修复原生 dialog 中 Toast/剪贴板回退、统一 DEBUG 报告头与精简/详尽导出；网页电视接力校验 origin、清理待处理请求并记录诊断。
- 全直连页和 API 缓存键升级到 0.1.69，源码/镜像由 scripts/build-direct-client.mjs 同步。CI、Pages/Workers smoke 与真实浏览器播放验收分别看待；不会自动部署生产 Cloudflare。
- 网页电视接力要求用户手动填写同一局域网电视 IP/端口和接力码；公共 Cloudflare 不执行家庭 LAN 的 mDNS/TCP 扫描，也不经 CF 转发视频。

### 播放调度与 Route B 内存预热
- Route B 修复 seek 租约续期作用域与媒体元数据事件竞态；起播优先准备 1 个 GOP，后续片段后台续接。
- 采用逐集、可取消、前台优先的播放地址预解析，避免大批低优先级请求堵塞当前播放。
- 桌面可设置 0–50 集的浏览器 RAM 正文预热；只缓存加密 Range 字节，单集最多 64 MiB，桌面总预算最高 1 GiB，并在淘汰或关闭详情时清零。该缓存仍受 CDN Range/CORS 与媒体地址过期时间限制。

### OpenHongGuo v1.1.3：明文视频 DRM 误判修复
- 固定 Go/WASM 与浏览器直连桥接使用自有 OpenHongGuo v1.1.3（commit `1709879da9a20c520e66fc12aeaacadd3419011f`），并验证 SDK/CENC 能力门禁。
- 修复明文 `video_tab` 视频因遗留 DRM 元数据被误判的问题；真正加密媒体仍保留 CENC/Range 与 EME-direct 实验路径。
- 本项目 Release 保持实验版，CI/Pages/Workers smoke 不代表浏览器真实有声播放，且不会自动部署生产 CF。

- 受保护 CENC 视频默认使用 Route B 连续双轨 MSE，CF 兼容模式作为手动备选；旧设置会迁移到 Route B 一次，其他预取/预加载数值保留。
- DEBUG 诊断总开关默认关闭：不加载/新增诊断日志、不显示 DEBUG 入口，也不发送服务端 DEBUG 请求头；需要排障时在播放设置里开启。
- GOP 展示时间窗按 GOP 自有样本的 min PTS / max PTS+duration 计算；重复追加保护、双轨缓冲范围诊断和 Range cache 命中副本处理均已覆盖自动化回归。真实画面、声音、缓冲恢复与跨 GOP seek 仍需浏览器验收。
- 连续缓冲/seek 回补、AAC edit-list 与静音片尾、lease 恢复、按 layout 隔离 Range callback 已纳入实现。
- CENC fMP4 track 索引缓存，WASM fMP4 二进制输出改为 Uint8Array；受保护媒体预热通过 waitUntil 后台串行执行，静态资源的版本参数及 HTML 缓存策略已同步。
- 完整 CI 和 Pages/Workers smoke 不等价于目标浏览器上的真实有声播放验证；版本迭代不自动部署生产 CF，也不自动创建 Release。

## [0.1.53] - 2026-12-08

### openhongguo v1.0.8：HEVC VPS/DPB-aware level normalization

- 混合 Go/WASM 与浏览器全直连桥接均固定升级到自有正式 `openhongguo v1.0.8`，tag 精确 commit `1868fed07a6cbeb72fbef76d0730d89d7476ecde`；构建 fetch 后核对完整 commit。
- 构建源码门禁新增 `internal/media/hevc.go: hvccRequiredDPB` 检查，确保两条 WASM 路径均含 HEVC VPS decoded-picture-buffer 感知的 level 归一化修复。
- 保留详情/分集调用链、V5 VideoTab 优先与有界回退、MiniReel 独立两小时播放身份、CENC/Range、路线 A/B 实验、媒体会话、HEIC 回退与 DEBUG。
- 共享匿名档案策略继续保持 `deviceResets=0`；不因普通播放错误自动 ResetDevice，不改变本地 IndexedDB 收藏、历史、进度或设置。
- 完整 CI 需重新验证 Go vet/test、Node/WASM、CENC native/WASM、Pages Functions runtime、Workers dry-run/runtime 及 Windows npm test。
- 这是 Next 实验线的 prerelease，仅发布源码快照与 build-info；不部署生产 CF，也不自动部署独立测试站。真实浏览器媒体、HEVC 解码、CENC/EME 和连续播放仍须单独验收。

## 历史基线：v0.1.53（2026-12-03)

- 混合模式和 `/direct.html` 全直连模式均升级到自有 `openhongguo v1.0.8`。
- 主站 DEBUG 的“更换当前会话匿名设备”仅作用于当前浏览器混合模式会话；`/direct.html` 有独立按钮，只更换当前浏览器 IndexedDB profile。
- 自动 `deviceResets` 保持关闭；两种模式都必须由用户明确触发更换。收藏、历史、播放进度和设置不清除。
- CI 不代表 Cloudflare Pages/Workers 已部署；生产仓库、域名和路由保持不变。

# 贝小果 Next：匿名客户端直连分级实验

贝小果 Next（xiaobei206/beixiaoguo-CF-next）是从既有贝小果 CF 应用中分离出来的匿名浏览器客户端实验线。它保留完整的发现、搜索、短剧详情、分集、收藏/历史、播放设置与 DEBUG，重点比较不同程度的浏览器直连，同时保留现有 CF 兼容播放作为基线。它不是生产仓库，也不是单纯的 CORS 检测页。

## 当前版本与判断（v0.1.53，2026-12-03）

- Edge 158 的 v0.1.44 media-internals 显示音视频轨均为 Unencrypted，audio/video decrypting demuxer stream 均为 false，音频解码器为 FFmpegAudioDecoder；当前普通 progressive MP4 的 Route A 没有进入我们需要的 CENC 解密链路。
- v0.1.45 在主站 DEBUG 增加用户手动触发的路线 B Range/WASM 预检：验证跨域 Range/Content-Range、使用现有 Go/WASM 打开 CENC layout、检查有限 mdat 窗口和实际 codec 的 MSE 类型能力。
- v0.1.46 针对 Edge 实测发现的 Go/WASM 偶发 `reading 'exports'` 失效错误，增加实例有效性检查、运行时退出标记、一次性恢复重试，以及并发客户端/模拟退出恢复回归测试。此改动是失效恢复，不宣称已定位所有底层崩溃原因。
- openhongguo 已正式发布并存在可解析的 `v1.0.5` tag；它指向 commit `d8b8fcf706bcf711c43d6b29d4556096ca8f6e28`。Next 构建默认固定该正式 Release；仍可通过 `BXG_OPENHONGGUO_REF` 显式覆盖。固定版本避免后续 main 移动导致构建不可复现。
- 预检不是播放器。明文正确性、fMP4 重封装、SourceBuffer append、真实音视频播放、seek 和连续播放仍待实现与验收。
- 默认 CF 兼容模式不变，不自动回退，不下载整集。预检读取限额为单次 Range ≤2 MiB、最多 32 次、CENC 累计响应正文 ≤4 MiB；moov 上限 2 MiB，最多检查 4 个 64 KiB 窗口。
- Next 的匿名身份轮换必须由用户明确操作，混合模式与全直连 SDK 均禁用自动 deviceResets。主站 DEBUG 的“更换当前会话匿名设备”只重置当前浏览器的 CF profile；`/direct.html` DEBUG 的“更换当前浏览器匿名设备”只重置当前浏览器 IndexedDB profile。SDK 注册失败时尝试恢复旧档案。两者均不清除收藏、历史、进度和播放设置。生产参考仓库 xiaobei206/beixiaoguo-CF 只读；本轮不进行 Pages 手工部署或生产部署。

## 历史记录：v0.1.42（2026-12-01）

- 用户提供的 Edge 158 / 0.1.41 DEBUG 已证明：第 4、5 集音轨的外层 sample entry 为 `enca`，保护 scheme 为 `cenc`，最终 EME 配置也报告 `audioProtectionState=protected`。因此 v0.1.41 中“明确清音轨就从 EME 能力中移除”的分支没有在这些分集上触发；它不是本次失败的解决方案。
- EME 链本身已执行：没有 PSSH 时 `keyids` session 请求成功，license update 成功，状态为 `usable`，媒体 metadata 与缓冲也能读出。但第 3、4、5 集均在 AAC 包解码时报 `PIPELINE_ERROR_DECODE`，具体包摘要为 `timestamp=-46440 duration=23220 size=185 encrypted=0`。这不足以单独证明是负时间戳问题，也不能证明音轨是清流。
- 源码复核发现旧 fallback 只从视频 `tenc` 的 default KID 生成 `keyids` init data，没有把音轨的 default KID 纳入请求。v0.1.42 现在分别输出视频/音轨的 CENC 辅助框名称，以及只表示相等与否的 `videoAudioDefaultKidMatch`；原始 KID 和 ClearKey 不写入 DEBUG。
- 当 PSSH 缺失时，v0.1.42 会收集所有可验证、受保护音轨/视频轨的 distinct default KID，构造一个多 KID `keyids` 请求，并把 `kidCount`、`kidTracks` 和 KID 是否一致写入 DEBUG。当前上游接口只提供一个 ClearKey，因此实现会将这个已知 key 映射到本次请求列出的每个 KID；如果实际不同的 KID 对应不同密钥，仅凭单 key 接口仍无法保证解密成功。这是带边界的验证尝试，不等于确认已修复。
- 同时修正了 DEBUG 的字段顺序：以前单条事件最多保留前 32 个字段，音轨 TENC / 加密辅助框信息在导出时被截掉；现在把关键字段放在这个上限内。
- v0.1.42 的回归测试覆盖逐轨 CENC 辅助框、默认 KID 相同/不同、多 KID initData 与 ClearKey response。[CI Run #46562432923](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46562432923) 已通过 Windows `npm test` 与 Linux 静态/SDK、Pages Functions/Workers 构建和 runtime smoke。**Edge 实际播放仍待本版本验证；不能把代码提交或 `usable` 状态等同于播放成功。**
- 生产参考仓库、正式 Pages/DNS/Worker routes 与用户流量保持不变。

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
