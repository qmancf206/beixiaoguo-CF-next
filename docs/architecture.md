# Route B 技术决策补充（2026-12-08，v0.1.54）

## 已冻结的方向

- 路线 A 保留为显式实验但暂停 EME 参数排列组合；默认 CF 兼容模式不改变。按 P0 → B1 首个 GOP → B2 连续播放/seek/跨设备推进。
- B1 采用音视频双 SourceBuffer。每轨独立 Init Segment（ftyp + 单 trak moov + mvex/trex）与 Media Segment（moof + mdat）；Go/WASM 负责 ISO-BMFF 解析、解密和封装，JS 负责 MSE 调度、取消、缓冲水位与诊断。
- 视频 trun 必须支持 version 1 的有符号 sample_composition_time_offset（flag 0x000800）。sample_flags-present 是 0x000400，first_sample_flags-present 是 0x000004；这两个 trun 字段/flag 不得混淆。按真实同步样本信息设置 sample_is_non_sync_sample 与随机访问点。
- 处理 ctts version 1 的有符号 composition offset 时，保留 DTS 与 CTS 的区别；不能把时间戳全改为 presentation order，否则 B 帧解码顺序错误。
- AAC 时间轴以真实源 elst / roll sample group 为准，Init Segment 保留或按 ISO BMFF MSE 合法转换 edit semantics；不要未经目标浏览器/实际声音验证就把 timestampOffset=-2048/44100 + appendWindowStart=0 当作等效 decoder preroll。appendWindow 会丢弃窗口外 coded frames，不是保证它们先被 decoder 消费的机制。
- HEVC 归一化复用 openhongguo v1.0.8 的 DPB-aware Level 选择，并保持 hvcC general_level_idc 与 VPS/SPS 参数集内 general_level_idc 的一致性；处理对象是内存中的 moov，长度/box offset 必须保持稳定。
- GOP Range 通过样本表按文件 offset 计算并合并相邻/重叠区间；1–2 个请求是优化目标，不作为所有 interleaving 文件的硬保证。必须受现有 max requests / max bytes 限额约束。

## 预期 WASM 接口（设计目标，尚未实现）

1. `open(id,totalSize,keyHex,exp,leaseId)`：复用 MP4/CENC layout，准备双轨样本索引与 GOP 映射，返回 duration、videoCodec、audioCodec、audioEditOffsetSec、gopCount 等不含密钥的元数据。
2. `buildInitSegments(id,leaseId)`：返回 `videoInit` 与 `audioInit`。
3. `buildGopSegments(id,gopIndex,leaseId)`：根据双轨样本索引合并 Range Fetch、AES-CTR 解密并返回 `videoSegment`、`audioSegment`、`startSec`、`endSec`。

## B1 验收门槛

- 用真实 progressive MP4 样本验证样本映射、IV/subsample map 与解密后的样本字节正确性。
- 验证 video/audio 两个 SourceBuffer 能分别 addSourceBuffer 和 append 初始化段、首个 GOP；检查 timestamp、decode order、random access 与 buffered ranges。
- 必须取得真实 `loadedmetadata`、`playing`、可见首帧和可听音频。`isTypeSupported`、WASM ping、字节变化和 append 不报错均不足以单独宣布成功。
- AAC 必须验证首段 priming、edit list、roll recovery，以及音画首帧同步；仅通过 timestampOffset 数值推算不算验收。
- 本设计不会导致本版 Route B 预检自动接管播放；P0 之后仍需要单独 B1 实现与设备验收。

---

# 贝小果 Next 架构：兼容模式、路线 A/B 与全直连实验

## 项目目标和边界

xiaobei206/beixiaoguo-CF-next 是匿名浏览器客户端实验线，保留完整 CF 应用功能，并通过明确模式对照，验证浏览器直连的可行范围。无账号登录、不建立持久用户数据库；收藏与历史在浏览器本地。生产参考仓库 xiaobei206/beixiaoguo-CF 只读，测试不能改动生产 Pages/DNS/Worker routes 或正式流量。

## v0.1.45：路线 B 的有界 Range/WASM 可行性预检

- 主站 DEBUG 的 Route B 预检仅由用户手动触发；它复用本次 Route A 会话内存中的上游媒体地址与 ClearKey，不把二者写入 DEBUG/localStorage。
- openhongguo 正式 `v1.0.0` Release/tag 已核实存在，tag 指向 `3d2131120b310b66805ff0d7b19a9b922b3ca5c7`。构建默认固定到 `v1.0.0`；必要时仍可显式设置 `BXG_OPENHONGGUO_REF`。
- 首次探测要求直连请求返回 206 Partial Content，并要求 Content-Range 对请求区间及总长度可读、有效且一致。Range Fetch 不可读时只记录可观察到的网络/CORS/HTTP 类别，不凭单条 TypeError 断定一定是 CORS。
- CENC layout fetch 限制为最多 32 个请求、累计 Range 正文不超过 4 MiB、单个响应不超过 2 MiB；metadata probe 另有 2 MiB moov 上限。只检查最多 4 个 64 KiB mdat 窗口。
- 使用现有 edge-cenc/cenc Go/WASM progressive MP4 CENC 解析器；报告 protected layout 是否打开、有限 mdat 窗口内是否出现字节变化。字节变化不等于逐字节明文正确。
- MediaSource.isTypeSupported() 仅报告浏览器的类型能力声明。v0.1.45 尚未完成样本级正确性验证、progressive MP4 到合法 fMP4 初始化段/媒体段转换、SourceBuffer.appendBuffer 或真实播放/seek 验收。
- 默认兼容模式保持原样；Route B 预检失败不自动切换播放，不进行全片下载，也不触发生产部署。

## v0.1.37：路线 A 的有界诊断

- `assets/cenc-probe.js` 和 public 发布副本执行纯内存 ISO-BMFF 诊断：先读取不超过 64 KiB 的前缀，最多读取 2 MiB 的完整 `moov`，同时支持 `largesize` 和 `moov` 位于大 `mdat` 之后。
- 摘要字段包括 `hvcC` 得到的 RFC 6381 codec、`frma`/`schm`/`tenc`、`pssh` 数量和 SystemID、常见 AAC codec 与 Range 状态。读取采用 CORS、`credentials: omit`、`no-store`、`no-referrer`；不将完整 URL、密钥、KID 或媒体正文写入 DEBUG。
- EME A1–A7 是相互独立的能力协商，并非真实播放验收。只在完整 `hvcC` 成功解析后运行 A4–A6；元数据探测失败时保留旧 codec 候选继续 Route A。
- 18 秒没有 `loadedmetadata` 时记录播放器状态快照，以把“网络/解复用尚未打开”和后续解密/解码问题分开；需要与 DevTools Network 及 `edge://media-internals` 联合判读。

## 受保护 CENC 媒体的三条路径

### 默认兼容模式（基线，不随 A 失败自动变化）

前端通过同站 /api/v1/* 使用 CF Pages Functions/Worker 处理匿名 API、SDK/profile、播放模型、图片和 DEBUG。受保护 CENC 媒体由浏览器请求 CF 媒体会话的 Range 数据，CF 端使用现有 MP4 布局解析和 AES-CTR CENC 解密，按请求区间返回可读媒体。普通非保护媒体尽量让浏览器直连上游。此路线保留为当前默认兼容基线。

### 路线 A：浏览器原生 Range + EME ClearKey（优先验证，已实现但未验收通过）

- CF 仍处理匿名 API 与播放模型；播放响应使用 Cache-Control: no-store 和 Referrer-Policy: no-referrer，短时上游地址和 ClearKey 仅交给当前页面内存。
- 将上游媒体地址交给原生 HTMLVideoElement。由浏览器原生媒体管线请求上游 Range，并使用 EME ClearKey 处理 CENC；视频正文不经过 CF 媒体代理。
- 优点是不需要自建浏览器媒体传输与播放器交付管线。缺点是依赖上游允许浏览器媒体请求，并且目标浏览器/操作系统必须同时支持具体 EME ClearKey、CENC scheme、codec/profile 和容器组合。
- 实现文件包括 assets/clear-key.js（源）与 public/assets/clear-key.js（发布副本）；v0.1.35 起配置中显式传递非空音视频能力，v0.1.36 在 EME access 前记录每个 MIME 候选的 video.canPlayType()、MediaSource.isTypeSupported() 及候选来源 capabilityBasis。
- canPlayType()=probably 与 MediaSource.isTypeSupported()=true 不是 EME 协商成功或真实解码成功的证据。是否能够打开媒体，需看 EME 各阶段、媒体请求及 loadedmetadata；是否真正开始播放还要看 playing/缓冲和错误事件。
- Route A 不进行 CF 整段媒体预热，不静默自动回退。ClearKey、完整签名媒体 URL 与设备秘密不得写入 DEBUG、localStorage、观看历史或服务器日志。

### 路线 B：浏览器本地 Range + 自有 CENC WASM 解密（备选架构，完整管线未完成）

目标链路：浏览器 Fetch 直接访问上游的加密 MP4 Range → 浏览器中的 CENC layout/decrypt 实现解析并解密对应区间 → 将结构正确的明文媒体交给浏览器原生解码器。视频正文同样不经过 CF，且不依赖浏览器 EME ClearKey。

- 可复用/移植评估的现有代码：edge-cenc/cenc/layout.go（progressive MP4 CENC 样本布局、加密子样本范围、AES-CTR 区间解密与等长元数据改写）及相应 Go tests。仓库中的 Go/WASM 运行时或 ping 只能证明模块能启动，不能证明这条 B 播放管线已实现。
- 浏览器 Fetch 直连要求上游 CORS 实际允许页面读取响应正文及 Range 头；原生 video 可请求媒体与 JS fetch 可读响应是不同验证点。不能根据单个 206 就宣称全程通了。
- 核心工作不是只加载 WASM。需要设计可靠的媒体交付（优先评估 Media Source Extensions / SourceBuffer 是否适合当前 progressive MP4；不要假定把任意分段字节 append 就构成合法媒体段）、初始化与 moov 处理、跨 Range 的样本偏移与 CENC IV/子样本解密、视频 seek、分段调度、请求取消、乱序响应、ABR/切集生命周期、背压/内存上限和错误诊断。
- 不以“下载整集到 Blob 再播放”冒充 Range 直连方案；可用很小的、有界原型验证关键假设，但不能把原型当成正式播放器。
- B 的第一个目标应是“同一集在一个明确支持 HEVC 的浏览器里，经浏览器 Fetch + WASM 解密后出现 loadedmetadata/可见画面”，再逐步验收拖动、切集与连续播放。跨浏览器支持另行验证。

### 全直连实验（/direct.html，与路线 A/B 独立）

该页面在浏览器中加载 openhongguo Go/WASM SDK，并以 Fetch 直连匿名设备注册/API，再请求媒体 CDN。其当前受保护流实现也尝试原生 EME ClearKey，故它不是路线 B，也不能与主页混合模式路线 A 混为一谈。注册预检失败时不继续做依赖注册的请求。DEBUG 记录阶段、可读响应头与底层错误，include/omit 可用于 Cookie 凭据对照；omit 不会绕过 OPTIONS 预检。不得使用 no-cors 或伪造 Host。

## 动态播放与缓存设置

主页「⚙ 设置」中的预解析、CF 媒体预热、浏览器 video 预加载是三个独立设置。预解析只解析后续播放模型/地址；媒体预热只对指定受保护 CENC 媒体执行既有边缘处理并受上限约束；隐藏 video preload 是浏览器提示，不保证下载。路线 A 将 CF 媒体正文预热归零；路线 B 一旦原型启动也不应误把上游媒体正文拉到 CF。

## DEBUG 和证据等级

- 混合模式：前端事件、X-BXG trace 和 /api/v1/debug/logs，包含上游 API、SDK、播放模型、媒体 Range、CENC layout/decrypt、缓存和播放器状态。
- 路线 A：EME configured/init stage、codec candidate support、encrypted、媒体打开与错误阶段；不存密钥、完整 URL 或媒体正文。
- 路线 B：需分别记录浏览器 Range Fetch 的请求区间/可读状态/响应头/正文长度、WASM layout/decrypt 结果、输出媒体片段、SourceBuffer 状态、播放器事件和请求生命周期；同样不导出密文/明文样本、完整签名 URL 或内容密钥。
- 全直连：浏览器 Fetch transport、credentials、SDK 生命周期、可读 CORS/Range 头与播放器状态。

CI/npm/Go/WASM smoke 只证明自动化覆盖到的代码契约、构建和初始化；它们不证明目标上游跨域行为、真实 CENC 解密、播放器交付、目标操作系统解码或线上部署。浏览器实测、测试站部署和生产部署是不同证据。

## 版本与安全边界

当前 v0.1.36 主线及 A/B 技术评审状态见 HANDOFF-CN.md 与 docs/AI-STUDIO-REVIEW-CN.md。任何真实播放测试都使用独立 HTTPS 测试站。未经用户明确授权，禁止修改生产仓库、域名、Pages 绑定、DNS、Worker routes 或正式流量。
