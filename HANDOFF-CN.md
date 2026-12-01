# 贝小果 Next 当前交接状态

## 当前阶段：v0.1.41 — 根据 Edge 音频解码失败修正 EME 音轨能力声明（代码 CI 已全绿，待测试 Pages / Edge 实测）

### 0.1.40 浏览器证据（2026-12-01）
- 导出的文件明确标记 version: 0.1.40，生成于 2026-12-01 01:55:49（页面时区 Asia/Shanghai）。
- hasPssh=false，但新 fallback 已实际运行：license-session-requested 的 initDataType=keyids、source=tenc-default-kid；随后 eme-license-updated 成功，eme-keystatuseschange 为 usable。因此缺失 PSSH 的 EME 会话启动缺口已被代码补上。
- 播放器能够读取 metadata，时长 103.44 秒（另一分集 160.78 / 138.86 秒），缓冲一度增长至约 20–30 秒；随后仍报 PIPELINE_ERROR_DECODE: Failed to send audio packet for decoding: timestamp=-46440 duration=23220 size=185 is_key_frame=1 encrypted=0。
- encrypted=0 表示这条出错音频包在 Chromium 管线中被视为未加密。仅凭这一点无法断言音频样本数据损坏，也不能把负时间戳单独认定为根因；后续要核对音轨本身的保护标记及 EME configuration 是否准确描述了哪些轨道需要受保护能力。

### v0.1.41 本轮改动
- assets/cenc-probe.js 与 public/assets/cenc-probe.js 现分别输出音轨 sample-entry type、scheme、tenc 状态和 audioProtectionState。只有看到普通 mp4a 且无保护 scheme / tenc 时才判定 clear；遇到 enca / protected tenc 判定 protected，不确定情形保留 unknown。
- Route A 的 EME configuration 只在 audioProtectionState=clear 时省略 audioCapabilities。这样不再把已知清音轨错误声明为受保护音频能力，同时保护视频仍声明实际视频 codec；音频为加密或未知时保留旧行为。
- DEBUG 新增 audioProtectionState、audioCapabilityPolicy，并继续单独记录浏览器对音频 MIME 的 canPlayType / MSE 支持，避免因为 EME configuration 不再包含清音频能力而丢失普通解码能力证据。
- EME matrix 的 A7 实际音视频组合会按已识别音轨保护状态调整；新增 mp4a 清流 / enca 加密音轨解析测试、清音轨能力配置测试和静态门禁。
- 页面、静态模块查询参数、应用版本统一至 0.1.41。该变更是有界、可回归的协议语义修正，不保证一定解决当前 AAC 包解码错误；真实 Edge 结果仍是必要验收。

### 当前验证与下一步
1. [GitHub Actions Run #46558753342](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46558753342) 已全绿：Windows npm test、Linux 静态检查/SDK 测试、Pages Functions 与 Workers 构建及 runtime smoke。首次 Run #46558515979 仅因 Functions 内部版本常量未同步失败，后续提交已修正。
2. 代码 CI 全绿后，测试 Pages 需实际更新至 0.1.41。Edge 158 再播放同一分集，检查新 DEBUG 中 audioProtectionState、audioCapabilityPolicy、eme-config.audioCapabilities、license usable 和最终错误。
3. 若仍是同一 PIPELINE_ERROR_DECODE，下一步需要更深的音轨/MP4 样本级证据；不要再反复检查已经通过的 Referer / keyids / usable 环节。不要仅因 timestamp=-46440 就硬改时间戳。
4. Firefox 161 继续暂缓；先完成 Edge 路线 A 的实际播放验证。

### 安全与发布边界
- 本轮只修改 xiaobei206/beixiaoguo-CF-next 开发仓库的主干，不操作 Pages 控制台，不宣称测试站已部署。
- 生产仓库 xiaobei206/beixiaoguo-CF、生产域名、DNS、正式 Pages/Worker routes、Secrets 和用户流量保持不变。

---

## 当前阶段：v0.1.39 — Route A Edge Referer ACL 修复（待真实复测）

### 已确认的 Edge 证据
- Edge 158 的原生 `<video>` GET 请求返回 HTTP 403；上游 Tengine 正文明确为 `denied by Referer ACL`。请求头有 `Referer: https://beixiaoguo-cf-next-test.pages.dev/`、`Origin` 为测试站 origin、`Range: bytes=0-`、`Sec-Fetch-Dest: video`、`Sec-Fetch-Mode: cors`。
- `edge://media-internals` 显示 `org.w3.clearkey` 且 `kIsCdmAttached=true`，只证明 CDM 已附加，不证明 initData、license、key status、解密或播放成功。
- 同轮路线 A 的 JS Range 探测明确使用 Fetch `referrerPolicy: "no-referrer"`，此前返回 206。用户不再需要寻找或重新导出该请求；这条历史诊断结果已足够指导本次低风险修复。

### v0.1.39 改动
- 根因校正：`HTMLVideoElement` 没有标准的 `referrerPolicy` 内容属性；给 `video.referrerPolicy = "no-referrer"` 只是 expando，不能控制原生媒体请求。Edge Network 已实证它仍发送页面 Referer。
- `public/_headers` 全局响应头从 `Referrer-Policy: strict-origin-when-cross-origin` 改为 `Referrer-Policy: no-referrer`；这才是当前站点 HTML 文档响应的服务器策略。原策略会在跨域 HTTPS 请求中发送来源 Origin（Edge Network 里看到的正是测试站根 URL）。主页同时保留最早期 `<meta name="referrer" content="no-referrer">` 作为文档层兜底。GET/CORS 请求的 `Origin` 仍会照常发送。
- 移除无效 video expando；DEBUG 改为记录 `document-no-referrer`；静态检查与浏览器客户端回归测试防止策略退化；同步缓存版本与项目版本至 0.1.39。
- 不修改默认兼容模式、CENC WASM、媒体代理、生产仓库或正式部署。代码提交：`0cb1f1a41e8a747d82ec8a19595011a043a4edc1`。
- [GitHub Actions CI Run #119](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46465440816) 已全绿：Windows npm test；Linux 静态检查/SDK smoke；Cloudflare Pages Functions 构建与 WASM runtime smoke；Cloudflare Workers 构建与 WASM runtime smoke。CI 不替代 Edge 真机验证。

### 下一步（只测 Edge）
1. 等独立测试 Pages 部署到 v0.1.39 后，用 Edge 158 播放同一集一次。
2. 首先只看原生媒体 Network 请求：期望不再出现 `Referer`，且不再得到 `denied by Referer ACL`。如果返回 206/200，再看是否出现 `encrypted`、`loadedmetadata`、`playing` 和 key status。
3. 如果 Referer 已消失但仍 403，下一步核对 CDN 是否拒绝无 Referer 或是否要求其他准入条件；不要先改 Worker 伪造头。
4. Firefox 161 暂缓，待 Edge 媒体请求链打通后再回来处理 EME `NotSupportedError`。

### 发布边界
- 本次只更新 `xiaobei206/beixiaoguo-CF-next` 开发仓库。没有触发 Pages 部署，没有修改 `xiaobei206/beixiaoguo-CF` 生产仓库、正式域名、DNS、Pages/Worker routes、Secrets 或用户流量。
- CI 自动化通过不等于 Edge 真机播放通过；测试站部署和 Edge 复测仍是验收门槛。

---

## 当前阶段：v0.1.38 — CENC 并发缓存与流租约修复

### 当前代码与 CI 证据（2026-11-30）
- 主线提交：`53f971571d548737e65330bbcdd83de384eedaf7`；[GitHub Actions CI Run #116](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46448991510) 已全绿：Windows npm test、Linux 静态检查、Pages Functions 构建与 WASM smoke、Workers 构建与 WASM smoke。
- Go/WASM 的 8 项布局 LRU 改为“空闲布局目标上限”：只淘汰没有活动 lease 的最老布局；活动布局允许短时软溢出，异常保护上限为 64。
- 同 token 冷布局初始化增加 singleflight；多个 Range 请求共用同一次布局解析，但每个媒体响应有独立 lease ID，释放一个请求不会影响同 token 的其他请求。
- `cencFetchContexts` 改为活动初始化保护的 32 项软上限注册表，连续 120 秒无 Range 活动会触发兜底回收。
- 媒体流正常完成、上游截断、解密失败和浏览器 cancel/seek/切集，均进入幂等 lease release。加入 20 路首块后取消、33 个并发 context、9 个活动 layout、同 token singleflight 和双租约隔离回归。
- Go `Layout.Decrypt` 源码注明可对不重叠缓冲区并发调用；当前每个媒体 Range 解密独立响应 buffer，布局元数据只读。
- CI 通过只证明自动化测试/构建覆盖，不代表真实 Cloudflare isolate 压测、CF CPU 成本或真实视频播放验收。本轮未部署测试站，也未触碰生产仓库、生产域名、Pages/Worker routes 或正式用户流量。

### 当前路线边界
1. **默认兼容模式 / 路线 B 基线**：继续由 Cloudflare 边缘逐块读取 Range，并由 edge-cenc WASM 解密；流式媒体正文仍不是整段缓存。当前本轮修的是 isolate 内缓存生命周期，不改变播放模式。
2. **路线 A — 原生 Range + EME ClearKey**：仍是限时取证路线，Firefox 的 `NotSupportedError` 不能仅凭现有日志认定根因；Edge 的 EME 初始化完成也不等于媒体已打开/出画。若主站记录到 `NotAllowedError`，立即再次点击播放，把用户激活限制与媒体/EME失败分开。
3. **路线 C — 浏览器 Fetch Range + 本地 CENC WASM + fMP4/MSE**：尚未实现/验收；必须先证明媒体结构、时间线重封装和 SourceBuffer 调度的必要前置条件。
4. `/direct.html` 是全直连 SDK 实验页，不等于路线 A 或路线 C。当前不引入 Shaka Player。

### 下一步
1. 在独立测试环境对真实 Cloudflare isolate 做 9 路活动流、33 路交错初始化和 20 路首块后取消压测；确认没有 layout/context 丢失、取消后租约可回收。观察 HTTP 结果与 DEBUG，不把 Node/WASM CI 代替 Cloudflare 证据。
2. 路线 A 做 Edge 158 / Firefox 161 有限真机定性，保留 Network 原生 Range、EME A1/A2/A4、`encrypted`、`loadedmetadata`、play reject 和 `media-internals` 证据；遇到 `NotAllowedError` 二次点击复测。
3. 路线 B 的真实成本用 Cloudflare CPU time / `cpuTime` / `outcome` 核验，禁止用 Worker 同步 `Date.now()` 或 `performance.now()` 差值推断纯 CPU 时间；本地 Node 同 WASM 64 KiB / 256 KiB / 1 MiB 分块基准仅作参考。
4. 在前述结果后再做路线 C 的随机 Range / MP4 结构体检；不得直接把 progressive MP4 任意 Range 当作合法 MSE media segment。

## 历史阶段：v0.1.36 — A/B 路线评审与真实浏览器证据校准
 — A/B 路线评审与真实浏览器证据校准

### 仓库与 CI
- 开发仓库：xiaobei206/beixiaoguo-CF-next；v0.1.36 应用代码基线为 40d198fbe58c0e828904b35a7fb78b337a7442be。
- 代码提交的 [GitHub Actions CI Run #72](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46416511900) 已成功；A/B 文档汇总提交 1253482c5225de5c98d7f3719f77ea1106640768 对应的 [CI Run #73](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46429653963) 也已成功，Linux 构建/Pages 与 Workers smoke、Windows npm test 全部通过。这些只证明自动化覆盖的构建与测试，不代表真实 CENC 视频播放成功。
- 最新用户提供的 Edge/Firefox 浏览器日志本身标注 v0.1.36 与独立测试站 beixiaoguo-cf-next-test.pages.dev。
- 生产参考仓库 xiaobei206/beixiaoguo-CF 保持只读；没有修改生产 Pages、DNS、Worker routes、正式 Secrets 或正式用户流量。

### 产品/播放路线边界（必须保持区分）

1. **默认兼容模式**：当前保留的基线。API/播放模型由同站 CF API 处理；受保护 CENC 媒体经 CF Range 会话读取并由 CF 端现有 CENC/WASM 解密。路线 A 失败不得令默认模式自动改变。
2. **路线 A — 浏览器原生 Range + EME ClearKey**：CF 获取匿名 API/播放模型后，把上游地址和本次播放 key 交给当前页面；原生 video 直接请求上游 Range，浏览器 EME 执行 ClearKey/CENC。优点是不自建浏览器媒体管线；短板是 EME、CENC 和实际视频编码/平台支持必须同时匹配。路线 A 已实现诊断，仍未验收通过。
3. **路线 B — 浏览器本地 Range + 自有 CENC WASM 解密**：浏览器 Fetch 直接读取上游密文 Range，浏览器中运行复用/移植的 CENC layout 与 AES-CTR 解密，然后以 MSE 或适合该 MP4 的其他方式交付给原生解码器。B 不依赖 EME，但必须自行完成合法 MP4/媒体段交付、分段调度、seek、取消、缓冲、内存约束。项目有 edge-cenc/cenc/layout.go 等服务端 Go/CENC 代码可评估复用；完整的浏览器 Range→decrypt→播放器管线尚未完成/验收。
4. **全直连实验 /direct.html**：浏览器本地运行 openhongguo Go/WASM SDK，直接读取匿名 API/上游媒体并尝试 EME。它既不是主页混合路线 A，也不是路线 B。

### v0.1.36 最新实测

**Firefox 161（日志生成时间 2026-11-30T12:50:10Z，episode 3、4）：**
- API/播放模型/设备注册成功，响应返回 codec=bytevc1、一个媒体 source。
- 候选能力日志：hvc1 与 hev1 videoCanPlayType=probably、AAC audioCanPlayType=probably；对应 MediaSource.isTypeSupported 都是 true。
- 但 requestMediaKeySystemAccess("org.w3.clearkey", ...) 阶段返回 NotSupportedError。此尝试没有进到 createMediaKeys/setMediaKeys/媒体打开。
- 解释边界：这是 EME 配置协商失败的直接证据，但单凭它无法区分 ClearKey/key system、候选组合、HEVC codec/profile 或平台 EME 支持哪一项触发拒绝。

**Edge 158（日志生成时间 2026-11-30T12:48:58Z，episode 4、5）：**
- codec-support 同样报告 HEVC 两种 MIME probably，MSE true，AAC probably/true。
- 部分播放尝试的 EME access、createMediaKeys、setMediaKeys、媒体源赋值阶段通过；采样末端可见 player.media.waiting，currentTime=0、duration=null、bufferedEnd=0、readyState=0。
- 截取的日志中尚无能证明视频打开或播放成功的 loadedmetadata/playing。因采集窗口可能过早结束，结论限定为“尚未证实成功”，不是断言永久失败。

**共同未解问题：**
- codec 候选来自 capabilityBasis=mapped-alias：上游标签 bytevc1 被映射成 hvc1.1.6.L93.B0 / hev1.1.6.L93.B0。实际源文件的 hvcC profile/compatibility/level 未读取完整。
- 先前有界 64 KiB Range probe 读到 HTTP 206、video/mp4 与 hvc1/encv/sinf/schm/tenc 等 marker；样本的 moov 声明尺寸约 175–271 KiB，probe 不足以涵盖完整 moov/hvcC。Fetch probe 206 不能证明原生 video request 成功。
- 以前的测试中出现过原生媒体路径 code 4/Format error；上游对原生 video 的 Range/响应和媒体加载事件仍需要在 Network 中实证。
- HEVC 支持是浏览器 + 操作系统 + 硬件/解码器组合属性；普通 MIME API 返回支持不表示受保护 HEVC 的 EME 完整播放链路支持。

### 本轮文档变更和首个下一步
- 新增 docs/AI-STUDIO-REVIEW-CN.md：自包含的项目介绍、A/B 设计、现有证据、当前不确定性与问题清单，可直接交给 Google AI Studio/Gemini 做独立技术评审。
- 同步更新 README.md、START-HERE-CN.md、AGENTS.md、docs/architecture.md、docs/direct-connect-validation.md 与本交接/开发日志，纠正旧的“Run #72 待验证”描述。
- 首先把 docs/AI-STUDIO-REVIEW-CN.md 的内容交给 AI Studio，要求对 EME 拆分诊断、HEVC RFC 6381/hvcC 校验、B 的最小 Range/WASM/MSE 原型方案给出有边界、有验证步骤的建议。
- 决策原则：不要无止境盲改 A；也不要因为 A 的 EME 失败就断言 B 不可行。若 A 被确认受平台 EME/codec 组合限制，可经评审后做一个小型、可回滚的 B 原型，而不是直接承诺完整重构。
- 本轮没有运行真实媒体解码验收，没有声称 v0.1.36 已在全浏览器/设备通过；生产仓库与正式部署保持未修改。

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
