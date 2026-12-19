## [0.1.69] - 2026-12-19 — 断点续播、Route B 取消与 CENC 防御性解析

- 新增本地保存观看集数/播放秒数、继续观看按钮、每 30 集选集分页、默认画质/倍速持久化及自动连播开关；不把播放进度上传服务端。
- 修复 Route B 预热无进展 Range 循环；取消传入 Range/WASM/layout 阶段，并以 aborted 事件区分主动切集与真实故障。
- CENC/MP4 加固顶层 box 数量、IV/常量 IV、senc 与 saiz 计数/条目、stsc 单调性、subsample 长度边界和 WASM JS 安全整数。fMP4 归一化在独立 moov 副本操作，新增并发不可变性/畸形辅助数据测试。
- 网页 Toast/剪贴板 Top Layer 回退、统一诊断报告头、精简/详尽导出；电视接力对 message origin 严格比对、关弹窗清理 pending、失败尝试恢复本机播放并记录诊断。
- 同步 API、版本文件、主站与全直连资源。待完整 GitHub Linux/Windows npm test、Pages/Workers smoke；不自动部署生产 CF，不宣称完成真实有声播放或电视实机联调。

## [0.1.67] - 2026-12-18
- 统一公共 Cloudflare 接力 API 的协议 v1 能力声明与 browser-to-local-bridge 请求字段。
- 明确 public edge 无家庭 LAN mDNS/TCP；实际投屏需要同一 LAN 的 N1/本地助手。主站与全直连页及运行时缓存键同步至 0.1.67。
- 需通过 npm test、静态版本门禁、Pages/Workers smoke；不宣称已部署或实机互通。

## [0.1.63] - 2026-12-11

- 受保护 CENC 视频默认路线改为 Route B，兼容模式变为手动备选；新增一次性迁移标记，把旧的 edge 默认偏好迁到 Route B，同时保留用户的预取/预加载数量。
- 播放设置新增 DEBUG 诊断总开关，默认关闭。关闭时不读取本地历史到内存、不产生前端新日志、隐藏两个 DEBUG 入口、不发 X-BXG-Debug；服务端 trace/debug bucket 仅在显式请求头存在时记录，并在关停请求中清理会话桶。
- 版本与 HTML/JS/API/cache query 同步到 v0.1.63；新增 Route B 默认和 DEBUG opt-in 自动化门禁，完整 CI 与真实播放验收继续分开记录。不创建 Release、不部署生产 CF。

---
## [0.1.62] - 2026-12-10

- 真实浏览器诊断发现 GOP 2 被重复追加 162 次，播放头约 11.5 秒但缓冲末端停在 8.27 秒。进一步核对 fMP4 源码后，发现 GOP end 曾取下一 GOP IDR 的 presentation timestamp，正 CTTS/B 帧重排可让其虚高。
- 新增 `gopPresentationWindow`，以当前 GOP 自身样本的 min PTS 和 max(PTS+duration) 计算窗口；`FMP4Info` 与 `BuildFMP4GopSegments` 统一使用该算法，并新增正/负 composition offset 回归。
- Route B 的 `isGopBuffered` 边界容差调整；append record 记录 generation，旧 generation 允许恢复性重试，同 generation 缺口 fail-fast。每条 append 事件增加视频/音频 buffered range，cache hit 不再长期保留副本。
- 版本与资源缓存键更新到 v0.1.62。Route B 仍属实验路线；待 CI 和真实测试站播放验收，不创建 Release、不触碰生产部署。

---
## [0.1.57] - 2026-12-08

- 统一 VERSION/package/API/主页和直连页资源 cache query 到 0.1.57，准备从已通过测试的 Go/CENC 双轨 fMP4 原型发布候选。
- 真实 B1 代码已经在前一基线 `3d301ca795b5f709051d8c8a52dcc029444a5584` 通过 CI：Go native synthetic-MP4 tests、WASM build、Linux/Windows npm test、Pages/Workers runtime smoke。
- 发布候选仍把 Route B 设置保持 disabled；DEBUG 只加载首 GOP，需真实浏览器确认画面和声音后才能开放选项。


## [0.1.56] - 2026-12-08

- 新增 progressive MP4 → 双轨 fMP4 Go packager 和 CENC WASM API (`fmp4Info`, `buildInitSegments`, `buildGopSegments`)。
- 清流 Init Segment 把 encv/enca 按 sinf/frma 转为 hvc1/mp4a，移除 CENC protection/auxiliary box；内存 moov 执行 DPB-aware Level normalization 和 parameter-set level 修复。
- GOP fragment 用 trun version 1、signed CTO、sample_flags、随机访问 flags；AAC 按源 elst 与 roll group 语义处理。新增 native synthetic-MP4 regression fixtures。
- DEBUG 新增首个 GOP MSE 验证：双 SourceBuffer append 和 loadedmetadata/loadeddata/playing 证据；不会自动开放设置中的 Route B，也不宣称声音/连续播放已验收。


## v0.1.55 follow-up · 主页选线测试同步
- CI 首轮发现浏览器客户端测试仍断言主页显示 Route A 和 full-direct selector；更新测试契约以匹配新的选线：主页只保留兼容播放，Route B disabled，独立全直连页保留。完整重跑待确认。

## [0.1.55] - 2026-12-08

- 移除主页受保护视频模式中的 Route A 选择，新增禁用状态的 Route B 选项；旧本地 `eme-direct` 设置升级后回到兼容路线。
- 移除主页 DEBUG 的全直连连接等级选择器/跳转；独立 `/direct.html` 全直连源码仍保留为回滚与证据采集路径。
- Route B 预检可从默认兼容模式当前受保护分集由用户点击启动：临时调用 no-store API 获取上游 URL/key，仅用内存变量探测，不日志化、不持久化、不切换播放器。
- VERSION、package、API、主页/直连页、Route B 与 ClearKey probe 缓存 query 对齐 0.1.55。Route B 仍需 B1 实现和真实播放验收，不在 UI 中虚标可用。


### 2026-12-08 · v0.1.54 最终验证完成（以代码 SHA `ae9998c` 为准）

- GitHub Actions CI Run [#48061859545](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48061859545) 已成功：Linux `npm test`、SDK/WASM smoke、Pages Functions bundle/runtime smoke、Workers dry-run/runtime smoke，Windows `npm test` 全部通过。
- Experimental Release Run [#48061859341](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48061859341) 已成功；`v0.1.54` prerelease 已发布：[Release 页面](https://github.com/xiaobei206/beixiaoguo-CF-next/releases/tag/v0.1.54)，包含 `beixiaoguo-cf-next-v0.1.54-build-info.txt`。
- 验证的代码提交：`ae9998ca5ee89419f40a726a0ada4ca9e0cf9462`。CI/Release 只验证自动化构建与模拟运行时；尚未部署独立 HTTPS 测试站、未做真实浏览器 Route B fMP4 append/出画有声/seek 验收，生产 `beixiaoguo-CF` 保持只读。
- 本轮经历两次静态门禁修正：一次修正 DEBUG 换行断言的反斜杠层级；一次重命名新增 CENC runtime source 变量，避免与既有构建检查变量重复声明。第三轮完整 CI/Release 全部通过，前两轮失败记录保留，不记作成功。

---

## 2026-12-08 · v0.1.54 静态检查变量名冲突修正
- Actions 明确显示新加的 `cencRuntime` 源码常量与原有 CENC bundle 变量重复声明；已重命名新增常量，未移除已有检查或削弱断言。
- 后续 Linux/Windows npm test、Pages/Workers runtime smoke 和 Experimental Release 需重新验证。


## 2026-12-08 · v0.1.54 CI 静态门禁转义修正
- 首轮 Linux Static checks 发现新加 DEBUG 换行断言误匹配正确的换行转义；已修正检查字符串的反斜杠层级，没有删除断言，也未更改播放器行为。
- 后续 CI 需重新运行并验证 Windows、Linux、Pages/Workers smoke。
## [0.1.54] - 2026-12-08

### P0：Route B / 主站运行时与缓存修复
- 新增共用 watchGoRuntimeExit：处理 Go WASM Promise 的异常拒绝和意外正常结束；服务端 CENC runtime、浏览器 Route B runtime 在 ready 后退出时使缓存失效，并清除对应代次的旧 API 引用。generation + Promise identity + ready callback identity 防止迟到旧事件清理新实例。
- Route B 的 cenc-probe、wasm_exec、cenc-range.wasm 缓存键统一到 0.1.54；Direct 构建复制 cenc-probe 和 runtime lifecycle helper。
- 主站预取写入请求时 requestedQuality，消费缓存时同时匹配 episode 与画质；无画质标记或不匹配的条目不会进入播放。
- 修复 DEBUG 的 join/split 换行；根 go.mod 升级到 openhongguo v1.0.8，保留 standalone WASM 构建脚本并提供显式 npm command。
- 自动化新增 Go WASM 退出观察器 resolve/reject 回归测试；最终 [CI Run #48061859545](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48061859545) 成功，覆盖 Linux/Windows npm test、SDK/WASM、Pages Functions 和 Workers runtime smoke。

### Route B B1 设计约束（不代表已经实现）
- 音视频双 SourceBuffer，各自 Init Segment 与 Media Segment 由 Go/WASM 生成。
- trun version 1 signed composition offsets；sample_flags / first_sample_flags 分别对应 0x000400 / 0x000004，随机访问点要有正确 sync 标记。
- AAC 以源 elst / roll group 语义为准；appendWindow 丢弃窗口外 coded frames，不足以证明 decoder 已消费 priming samples。
- HEVC 复用 DPB-aware level 算法，并保持 hvcC 与 VPS/SPS Level 声明一致；内存 moov 变换保持等长。
- GOP Range 区间按实际样本 interleaving 合并；1–2 个请求只是优化目标。WASM 计划接口为 open/buildInitSegments/buildGopSegments，不能泄露 key。

## [0.1.53] - 2026-12-08

### openhongguo v1.0.8：HEVC VPS/DPB-aware level normalization

- 混合 Go/WASM 与浏览器全直连桥接均固定升级到自有正式 `openhongguo v1.0.8`，tag 精确 commit `1868fed07a6cbeb72fbef76d0730d89d7476ecde`；构建 fetch 后核对完整 commit。
- 构建源码门禁新增 `internal/media/hevc.go: hvccRequiredDPB` 检查，确保两条 WASM 路径均含 HEVC VPS decoded-picture-buffer 感知的 level 归一化修复。
- 保留详情/分集调用链、V5 VideoTab 优先与有界回退、MiniReel 独立两小时播放身份、CENC/Range、路线 A/B 实验、媒体会话、HEIC 回退与 DEBUG。
- 共享匿名档案策略继续保持 `deviceResets=0`；不因普通播放错误自动 ResetDevice，不改变本地 IndexedDB 收藏、历史、进度或设置。
- 完整 CI 需重新验证 Go vet/test、Node/WASM、CENC native/WASM、Pages Functions runtime、Workers dry-run/runtime 及 Windows npm test。
- 这是 Next 实验线的 prerelease，仅发布源码快照与 build-info；不部署生产 CF，也不自动部署独立测试站。真实浏览器媒体、HEVC 解码、CENC/EME 和连续播放仍须单独验收。

## 2026-12-04：v0.1.52 修复 MiniReel health smoke 并通过全平台 CI

- 首轮 CI 的 Pages runtime smoke 在 MiniReel build-info 断言处失败；原因是 health diagnostics 没把 build script 的新字段序列化到 /api/v1/health?sdk=1。
- 已在 Functions API health diagnostics 透传 MiniReel 独立播放身份标记与两小时 TTL。
- 修复后 CI Run [#47369191263](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/47369191263) Linux build-and-smoke 与 Windows npm test 均成功；覆盖 Go SDK tests、Node tests、Pages/WASM smoke 和 Workers/runtime smoke。
- SDK 固定 openhongguo v1.0.7 commit d4080728a1ee077ac776314e3a33b9d9b39b1146；共享片库身份保持 deviceResets=0，MiniReel 独立身份只在其 playback route 中按 SDK 规则刷新。
- 本次仅更新实验仓库，真实测试站部署与浏览器媒体/CENC/EME 播放尚未验收。

## 2026-12-04：v0.1.52 / openhongguo v1.0.7

- Go/WASM 与浏览器直连桥接的 SDK 固定到自有正式 `openhongguo v1.0.7`，commit `d4080728a1ee077ac776314e3a33b9d9b39b1146`；源码门禁检查 `playbackIdentityProfile`、MiniReel TTL 与有界刷新实现。
- build-info 新增独立 MiniReel 播放身份字段；Node SDK smoke、Pages Functions 和 Workers runtime smoke 验证 SDK ref/commit、两小时身份缓存元数据。
- 保留 `deviceResets=0`：不自动调用共享片库身份的 ResetDevice；v1.0.7 的 MiniReel 专用播放身份仅在自身路由错误下刷新，不污染 IndexedDB 片库档案。
- 主站与全直连页面的 app/API/debug 版本、资源 cache query、CENC probe query、canonical 与 public generated direct-app 一并统一到 0.1.52。
- 真实浏览器媒体/CENC/EME 和独立测试站部署不由 CI 证明，仍待设备验收。

## 2026-12-04 补充：Next 详情修复 CI 已通过

- 代码 CI Run [#47159190863](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/47159190863) 与 docs CI Run [#47159496215](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/47159496215) 均成功。
- 本次仅更新 xiaobei206/beixiaoguo-CF-next 实验主线；没有部署独立 Pages 测试站，也不触碰生产 CF Worker、域名或用户流量。真实浏览器和上游播放待验收。

## [0.1.50 维护修复] — 详情接口调用链与原生客户端对齐（2026-12-04）

- 代码提交：`8bae85d1a24320dc233190010ae583f34247c8aa`。CF-next 的 `/api/v1/series/:id/detail` 从 `getSeriesBatch` 改为 `getSeries` 后接 `listEpisodes`，返回结构仍为 `{series, episodes}`。
- 只有分集请求返回 `ANONYMOUS_LIMITED` 时容忍空分集，确保仍显示已读取的 series；其他错误继续上抛。没有启用自动换身份，也没有增加无差别重试。
- 新增 Node helper tests，覆盖调用顺序、响应结构、匿名空分集、其他失败与空 series；加入完整 `npm test`。
- GitHub Actions CI Run [#47159190863](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/47159190863) 提交时运行中，待确认结果。
- Next 为独立实验线，本轮不部署测试站或生产环境；真实浏览器和实际上游响应仍待验收。

## [0.1.50] - 2026-12-03

### openhongguo v1.0.5 与手动匿名身份更换
- 混合模式与全直连 SDK 均固定升级至自有正式 Release openhongguo v1.0.5（commit d8b8fcf706bcf711c43d6b29d4556096ca8f6e28）；构建门禁验证播放 110001 处理及 ResetDevice 失败回滚实现。
- 主站 DEBUG 增加手动更换当前浏览器会话匿名设备；只重置该浏览器 CF 混合模式 profile，不影响其他浏览器会话。
- /direct.html DEBUG 增加当前浏览器 IndexedDB 匿名设备更换，保持自动 deviceResets=0；不会清除收藏、观看历史或播放进度。
- 混合 API client 和全直连 client 均不启用自动身份轮换，仍由用户明确点击后才手动更换。
- CI 的 Pages Functions/WASM 与 Workers dry-run/runtime smoke 仅验证实验构建；不代表测试站已部署或真实媒体播放已验收。

## 2026-12-03 — 修正 v0.1.49 SDK smoke 测试中的旧 pin

- 修正 scripts/smoke-sdk.mjs 将 openhongguoBuild.ref 和 commit 仍断言为 v1.0.3/旧 SHA 的问题，更新为 v1.0.4 / a74e7ea72249c8c16533e4ec4cb565d8daff1dc9。
- 同步 check-static.mjs 错误提示版本文字，并在 HANDOFF 记录前一轮 direct.html 资源缓存版本不匹配已解决。
- 新提交仍需重新执行 Windows/Linux npm test、WASM smoke 和 Release。
## 2026-12-03 — 修正 v0.1.49 全直连页面缓存版本

- 最新 Windows/Linux npm test 在 scripts/check-static.mjs:180 失败：`Full-direct page cache versions must match VERSION`。
- 直接证据：public/direct.html 的 `/assets/direct-app.js`、`/assets/direct-client.css` 和页脚仍为 0.1.48；将其统一改为 0.1.49。此前曾将该失败描述为 Route A/EME 断言，依据不足，现按日志更正。
- assets/clear-key.js 与 public/assets/clear-key.js 对 cenc-probe 的内部 import query 也已同步 0.1.49，保留原有 EME/CENC 检查。
- 重新运行完整 Windows/Linux npm test 和 smoke 后才能认为静态门禁已通过。
## 2026-12-03 — 修正 v0.1.49 Route A 内部模块缓存键

- v0.1.49 首轮 Linux/Windows npm test 失败于 scripts/check-static.mjs 的 Route A 静态门禁：assets/clear-key.js 仍导入 cenc-probe.js?v=0.1.48，与版本 0.1.49 不一致。
- 将 assets/clear-key.js 与 public/assets/clear-key.js 两份导入的 cache query 一并升到 0.1.49；保留原有 Route A EME audio/video capability、codec、metadata 和安全诊断检查，不删除断言。
- 更新 HANDOFF 记下失败原因与下一步；必须由新 CI 确认通过。
## 2026-12-03 — v0.1.49：固定 openhongguo v1.0.4，保持 Next 身份轮换需用户操作

- 升级默认 Go/WASM SDK 到 v1.0.4 / commit a74e7ea72249c8c16533e4ec4cb565d8daff1dc9；构建门禁检查新 SDK 的 110001 播放业务错误识别源码。
- 按 Next AGENTS/PROTOCOL 明确禁用失败时自动换设备：混合模式 API client deviceResets=0；全直连 WASM 已使用 deviceResets=0。SDK 升级不会改变 Next 的用户授权边界。
- 同步 0.1.49 版本、API、APP_VERSION、HTML 资源缓存、release metadata、README、CHANGELOG、HANDOFF/DEVELOPMENT-LOG。
- CI 及独立测试站仍需验证；不触碰生产 CF 仓库和生产部署。

## 2026-12-01 — v0.1.46：Go/WASM `exports` 失效恢复与并发回归

- Edge 158 v0.1.45 DEBUG 出现间歇性 502，边缘 error 是 `Cannot read properties of undefined (reading 'exports')`。这个错误不同于上游 HTTP 状态，也不同于 AAC `PIPELINE_ERROR_DECODE`。因没有调用栈，暂不能认定根因是并发或 Cloudflare Wasm 实例返回类型。
- 扩展 Go/WASM runtime failure classifier，精确匹配 Go program exited 与 undefined/null exports 错误；首个匹配错误会标记当前 Go runtime exited、失效 session client cache，并在同一次 API 调用里最多重建一次 runtime 后重试。非 runtime 错误不重试。
- Go loader 加强 `WebAssembly.instantiate()` 结果校验，确认 instance 存在且有 exports；Go run promise resolved/rejected 和初始化 catch 均写入 runStatus、退出标志及受限错误摘要。下一请求能识别 state.exited 并重建。
- 增加 Worker smoke 模拟旧 runtime 退出后重建新 generation；Node SDK smoke 同时用四个独立 Client 并发验证同一 Go runtime 的 JS Promise callback。
- 此版本仍未证明所有偶发 503 的根因，也未完成路线 B 预检的真实浏览器结果。普通 CENC EME 路线 A 音频错误未修复；生产仓库与正式流量未修改。


## 2026-12-01 — 固定 openhongguo SDK 到正式 tag v1.0.0

- 核验 GitHub Release `v1.0.0` 已发布，tag 能正常解析，最终指向 `3d2131120b310b66805ff0d7b19a9b922b3ca5c7`（commit message：`release: v1.0.0`）。
- Next 构建默认 SDK ref 从移动的 `main` 改为固定 `v1.0.0`；`BXG_OPENHONGGUO_REF` 仍可显式覆盖。构建链改成 `git init` → fetch 指定 ref → detached checkout，不再先检出移动中的 main。
- 该 tag 目标与当前 openhongguo main 相同；本次固定 ref 是为后续构建可复现，不更改 SDK 行为策略。CI #139 的预检代码使用的是同一目标 commit；本次依赖固定还需要由新的 CI 完整重跑验证。

## 2026-12-01 — v0.1.45：路线 B 直连 Range / CENC WASM 可行性预检

- 新的 Edge 158 media-internals 记录显示：音视频轨 encryption scheme 都是 Unencrypted，kIsAudioDecryptingDemuxerStream=false、kIsVideoDecryptingDemuxerStream=false，实际音频解码器为 FFmpegAudioDecoder。该证据支持当前普通 <video src> progressive MP4 路径未进入 CENC 解密管线；不外推为所有浏览器的统一结论。
- 新增手动 Route B 预检按钮；只复用当次 Route A 会话内存中的媒体 URL/ClearKey，不把二者写入 DEBUG、localStorage 或历史。默认兼容模式与失败行为保持不变。
- 预检限额：每次 Range ≤ 2 MiB、CENC Range 正文累计 ≤ 4 MiB、最多 32 次请求；独立 metadata probe 的 moov 上限为 2 MiB；最多检查 4 个 64 KiB mdat 窗口。
- 使用现有 edge-cenc/cenc Go/WASM 解析 progressive MP4 CENC layout，报告有限 mdat 窗口是否出现字节变化。该结果不是明文正确性证明，更不是播放成功证明。
- 新增实际 hvcC 视频 codec、音频 codec 与 MediaSource.isTypeSupported() 的分轨/组合能力探测；能力 API 不证明 SourceBuffer.appendBuffer 或实际解码成功。
- v0.1.45 未实现 fMP4 重封装、SourceBuffer 真实播放、seek 或连续媒体调度。是否部署测试 Pages 以独立确认记录为准；生产仓库与正式流量未修改。

# 开发日志 — 贝小果 Next

## 2026-12-01 — v0.1.44：解析 AAC roll 预滚信息及首样本 CENC 辅助数据

- 用户提供 v0.1.43 Edge DEBUG：第 5 集 audio media_time=2048 / timescale=44100，stts 首 delta=1024，首样本大小=185；报错 timestamp=-46440 μs、duration=23220 μs、size=185。第 6 集同样是 185 字节、1024/44100 的 AAC 样本和 2048 media_time。负时间戳绝对值正好等于 edit-list media_time，duration 正好等于一帧 AAC sample duration。
- 音轨 `sgpd/sbgp` grouping type 为 `roll`。ISO/Apple 定义它为 AAC decoder preroll/recovery group；Apple QuickTime 的典型 roll distance 是 -1，但编码器可使用其他值。它不是 seig 加密覆盖，v0.1.43 因此没有得出首样本的 roll distance。
- v0.1.44 诊断新增：signed roll_distance + sbgp 运行映射；edit-list media_time 微秒与 AAC frame 数换算；首个 senc 记录的 IV 长度、subsample count、clear/encrypted 字节统计，并与 saiz 长度和 stsz sample size 交叉校验。不输出 raw IV/KID/key/媒体正文。
- 新增 roll / senc / saiz fixtures tests；metadata DEBUG 单事件字段上限同步提升到 80，避免末尾样本校验项被截断。
- 最终代码 HEAD `6d306b774d4eaf8fa0376e6b1ff73535de0f5004` 的 [GitHub Actions Run #46585078498](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46585078498) 全绿：Windows npm test、Linux 静态/SDK smoke、Pages Functions 与 Workers 构建及 runtime smoke。测试站真实播放仍待用户复测；该提交只增加诊断，不改变 EME 或默认播放/回退行为。
## 2026-12-01 — v0.1.43：按 AAC 首包失败证据增加样本组/时间线诊断

- 用户提供 v0.1.42 的 Edge 158 DEBUG：第 5、6、7 集 `videoAudioDefaultKidMatch=true`、`kidCount=1`、`kidTracks=video,audio`；license 更新完成，key status 为 `usable`。KID 不一致和 EME session 无可用 key 不再是首要假设。
- 三集均在 currentTime=0 报同一 AAC 包错误：`timestamp=-46440 duration=23220 size=185 encrypted=0`。公开同类 Chromium 案例表明该错误也会出现于 AAC packet/MP4 音轨样本或时间封装不兼容；它不是 EME 专属错误，因此不能只靠继续调整 EME 初始化解决。这里是排查方向，不作为片源已损坏的结论。
- v0.1.43 增加音轨 `stsz/stts/ctts/mdhd/elst` 首样本/时间线摘要，并解析 `sgpd/sbgp` 中的 `seig` 首样本映射，区分 TENC 默认参数与首样本组覆盖，比较首样本 KID 与默认 KID但不输出原始 KID。
- 新增单元测试覆盖 sample-group clear/protected 覆盖、KID 同异、首样本大小、timescale、stts/ctts 和带符号 edit-list media_time；metadata DEBUG 上限调整至 48 项以容纳标量摘要。
- 本轮代码提交后的 CI 和测试站实播尚待核验。没有修改 Route A 之外的播放路径，也没有手动部署 Pages；生产仓库、域名、DNS、Secrets 和生产流量未改。
## 2026-12-01 — v0.1.42：按音视频逐轨 KID 覆盖修正无 PSSH 初始化

- Edge 158 对 v0.1.41 的实测显示：第 4、5 集音轨 sample entry 为 `enca`、scheme 为 `cenc`、`audioProtectionState=protected`；故 v0.1.41 的清音轨过滤分支未触发，不是这次媒体的解法。
- 没有 PSSH 时，现有 fallback 仅从视频 default KID 合成 `keyids` initData；日志却显示音轨也有 CENC protection scheme。现有 DEBUG 没有证明音视频 default KID 是否相同，且前 32 字段限制截掉了 audio TENC 末尾字段。
- v0.1.42 的 probe 按轨道输出 `senc/saiz/saio/sbgp/sgpd` 框名、音轨 TENC 字段和安全的 KID 关系布尔值；原始 KID 与 ClearKey 不输出。metadata DEBUG 将这些字段排到前 32 位，以便用户复制出来的诊断能保留实际证据。
- PSSH 缺失时，fallback 收集视频与音轨所有通过 TENC 校验、明确受保护且 KID 格式有效的 default KID，去重后提交多 KID keyids session；新增测试覆盖相同/不同 default KID、逐轨辅助框列表、重复 KID 去重及多 KID response。
- 当前接口只给单个 ClearKey，response 会把同一 key 映射至请求中列出的每个 KID。如果音视频 KID 确实不同且密钥不同，这仍不是完整的多密钥授权方案；本改动是验证并补齐 KID 覆盖，不预先宣称播放修复。
- [GitHub Actions Run #46562432923](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46562432923) 已通过 Windows `npm test`、Linux 静态/SDK 测试及 Pages Functions / Workers 构建与 runtime smoke。真实 Edge 播放仍待复测；本提交只动 Next 测试仓库，不触发手工 Pages 部署，不改生产链。

## 2026-12-01 — v0.1.41：按真实音轨保护状态构造 Route A EME 能力

- 用户提供的 v0.1.40 Edge DEBUG 证明 PSSH 缺失 fallback 已实际请求 keyids session，license update 成功，key status 为 usable；媒体元数据已打开，但第 3/4/5 集仍在音频包解码时报 PIPELINE_ERROR_DECODE，包摘要为 timestamp=-46440 duration=23220 size=185 encrypted=0。
- 此证据排除了“这次完全没有 EME session/没有可用 key”作为直接解释，但还不能单独确定 AAC packet 内容、音轨配置或负时间戳哪项导致解码器拒绝。
- cenc-probe.js 现增加独立音轨 protection summary：sample entry type、scheme、tenc 字段；仅普通 mp4a 且无 scheme/tenc 时分类为 clear，enca 或明确 protected tenc 分类为 protected，其余 unknown。
- Route A 遇到明确 clear 音轨时，不再将该音轨的 AAC MIME 声明成 ClearKey 保护能力，只为 EME 声明受保护的视频轨；unknown/protected 保留原配置。另单独保留 audio canPlayType / MSE 支持诊断，避免将“没有 EME audio capability”误解为浏览器不能解码 AAC。
- 新增清/加密音轨 parser tests、清音轨 EME 配置 test、实际媒体 A7 matrix test 和静态一致性门禁。同步 VERSION、package/UI 静态缓存、模块 URL 至 0.1.41。
- 首次 CI Run #46558515979 在静态门禁阶段发现 Functions 内部版本常量仍为 0.1.40；后续提交同步至 0.1.41，并把 audioProtectionState 纳入 EME matrix cache key。最终 [CI Run #46558753342](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46558753342) 已全绿：Windows npm test、Linux 静态/SDK 测试、Pages Functions 与 Workers 构建及 runtime smoke。真实 Edge 播放和测试 Pages 部署状态仍待验证；生产线未改。

## 2026-12-01 — v0.1.40：为无 PSSH 的 CENC 文件补齐 EME keyids 初始化

- Edge 158 的新一轮日志显示媒体时长 160.78 秒，缓冲曾推进到 29.38 秒；最终报 PIPELINE_ERROR_DECODE（音频包解码管线失败），errorCode=3。这不是播放成功，只说明媒体元数据和部分媒体字节已经可读。
- 元数据探测显示 videoScheme=cenc、defaultIsProtected=1、tencValid=true，但 hasPssh=false；运行时 encryptedEventSeen=false、initDataBytes=0。旧逻辑只在 encrypted 事件后创建 ClearKey 会话，因而对该文件没有启动可观察的许可证请求/密钥更新流程。
- 新增 tenc 默认 KID 解析；当 PSSH 缺失且视频轨受保护、KID 有效时，主动创建 keyids 初始化数据并走现有 EME ClearKey license-response/session.update 流程。带 PSSH 的文件保持原有事件路径。没有把 KID 或 ClearKey 写入 DEBUG。
- EME 配置增加 keyids 支持声明；补充测试覆盖默认 KID 解析、keyids initData 编码、ClearKey 响应的 KID 对应关系和非法 KID 拒绝。诊断补充 keyids-fallback 状态、初始化类型与会话请求源。
- 相关提交：[a8f17af](https://github.com/xiaobei206/beixiaoguo-CF-next/commit/a8f17af7faa6722881349837a20394662c42c947)、[ebcb338](https://github.com/xiaobei206/beixiaoguo-CF-next/commit/ebcb33803edf2f4b1b9bc83e205f55bc70320d22)、[8584f40](https://github.com/xiaobei206/beixiaoguo-CF-next/commit/8584f40190c17b0a124bcdb4027365cb47a15d3d)、[362cce2](https://github.com/xiaobei206/beixiaoguo-CF-next/commit/362cce2d102560cf33d1440ef358d8852c785814)。CI Run #46555439442 已全绿（Windows npm test、Linux 静态检查/SDK 测试、Pages/Workers 构建及 WASM runtime smoke）；实际 Edge 播放仍未验证，不能把 CI 通过等同于播放修复成功。

## 2026-12-01 — v0.1.39：修复 Edge 路线 A 原生媒体 Referer ACL

- 用户提供 Edge 158 Network：原生 `<video>` Range GET 被上游 Tengine 以 HTTP 403 拒绝，正文为 `denied by Referer ACL`；请求实际发送测试站页面 Referer。`media-internals` 显示 ClearKey CDM 已附加，但这不等于媒体已打开或已解密。
- 对照客户端源码发现：JS Range 探测正确使用 Fetch `referrerPolicy: "no-referrer"`；此前将 `video.referrerPolicy = "no-referrer"` 写到 HTMLVideoElement 上不具备标准请求控制效果。
- 根因进一步确认：`public/_headers` 的全局 `Referrer-Policy` 原先仍为 `strict-origin-when-cross-origin`，它会在跨域 HTTPS 请求中发送站点 Origin，正好对应 Edge Network 中的 `Referer: https://...pages.dev/`。现将全局 HTTP 响应策略同步改为 `no-referrer`，并保留主页 meta 作为兜底；静态检查同时锁定 HTTP header 与 HTML meta，防止只改其中一层。
- 不修改上游请求伪造头、不新增 Worker 代理、不改变默认兼容模式；未部署测试站或生产环境。代码提交 `0cb1f1a41e8a747d82ec8a19595011a043a4edc1` 的 [CI Run #119](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46465440816) 全部通过（Windows npm test、Linux 静态检查/SDK smoke、Pages/Workers 构建与 runtime smoke）。Edge 必须在测试站更新后实测 Referer 消失及媒体响应状态，才算修复验收。Firefox 暂缓。

## 2026-11-30 — CENC 并发布局租约、singleflight 与流取消释放

- 复核确认旧 8 项 WASM LRU 会无视仍在播放的活动流淘汰布局；同 token 冷初始化也未复用进行中的解析。
- Go/WASM 对布局增加独立 lease ID：8 项是空闲缓存目标，活动 layout 允许软溢出，64 项作为隔离内存风险的保护上限；同 token 冷启动通过 in-flight singleflight 只解析一次。
- 32 项 CENC fetch context 改为软上限，初始化中的 context 不参加常规 LRU 淘汰；120 秒无 Range 活动作异常泄漏兜底。
- 把幂等 release 接入媒体流自然结束、上游截断、解密错误及 ReadableStream.cancel()；取消路径不再依赖流自然 done 才释放。
- 新增 20 路首块后 cancel、33 路 context、9 路活动 layout、同 token singleflight、双 lease 独立释放回归。CI Run #116 全绿；这不是 Cloudflare isolate 真实压测或浏览器播放成功的证明。
- 本轮只推送开发仓库 main；未部署 Pages/Worker，没有修改生产域名、路由、Secret 或正式用户流量。


## 2026-11-30 — 修复前端 DEBUG 数组/嵌套字段丢失

- 主站 debugWrite() 之前仅接受 scalar，导致 psshSystemIds、statusNames 等数组虽已从 EME/MP4 探针产生，仍不会进入本地 DEBUG 导出。
- 改为限深、限量保存数组与嵌套对象；敏感字段名（ClearKey、KeyHex、KID、signature 等）在前端统一脱敏，文本脱敏关键词同步加强。
- 静态检查新增结构化 DEBUG 留存与敏感字段脱敏门禁。新提交 CI 通过前，不部署测试站。



## 2026-11-30 — 接通主站 DEBUG 的 EME 会话事件

- 主站 public/assets/app.js 原先只接收 encrypted、EME 配置、codec 能力和 license-error；新增的 message、key status、license-updated、waitingforkey、重复 initData、后台矩阵异常等事件没有进入可导出的 DEBUG。
- 已补齐这些事件的脱敏标量转发，并记录主站 video.play() 最终 resolve/reject 与错误名，便于区分 EME 配置完成和用户激活/自动播放拒绝。
- scripts/check-static.mjs 增加静态门禁，防止后续只增加事件源而忘记主站接收端。
- 本轮尚未进行真机播放验证；等待最新 CI 通过后再部署独立测试站。



## 2026-11-30 — 补齐 tenc constant-IV 保护条件

- 再次核对 tenc 条件字段：仅当 default_isProtected 为 1 且 default_Per_Sample_IV_Size 为 0 时，才读取 default_constant_IV_Size。
- 新增受保护 constant-IV 与未保护样本的回归夹具，并为点号分隔和 constant-IV 条件增加静态回归门禁。
- 以本次提交最新 CI 为准；此前的 Linux build/smoke 通过不替代新提交的全套回归测试。



## 2026-11-30 — v0.1.37 真机前源码精审修复

- 修正 assets/cenc-probe.js 与 public/assets/cenc-probe.js 的 tenc 字段偏移；修正 HEVC constraint flags 的点号分隔，并补充正确 tenc 夹具与多字节约束回归测试。
- startClearKeyPlayback() 不再等待 video.play() Promise 后才返回 cleanup；将 EME A1–A7 矩阵从播放关键路径移至后台，元数据探测上限改为 2.5 秒。
- 新增 EME key status / message / license-updated / waitingforkey 事件日志，并对重复 initData 去重。
- API DEBUG 现在按敏感字段名统一脱敏，并在限深、限量条件下保留数组和嵌套字段，避免关键诊断信息被丢弃。
- 本轮修改须以对应 GitHub Actions CI 结果验收；CI 不等于 Edge/Firefox 真机播放通过。独立测试站部署与实测尚未执行。



## 2026-11-30 — v0.1.37：路线 A 诊断补齐

- 新增有界 Range/完整 moov 探测和 ISO-BMFF 元数据摘要，解析实际 hvcC/RFC 6381、frma、schm、tenc、pssh 与常见 AAC esds；不跨分集缓存 moov。
- 新增独立 EME A1–A7 诊断，并在实际 hvcC 可用时以真实视频 codec 进行配置协商；主播放器新增 18 秒无 `loadedmetadata` 的状态快照。
- 新增 `tests/cenc-probe.test.mjs`；CI 负责 Node 回归、Windows npm test、Pages/Workers 构建与 smoke。CI 结果不等同真实浏览器播放结果。
- 未实现完整路线 B MSE/fMP4 播放管线；未部署独立测试站，未改生产仓库或正式环境。

## 2026-11-30 — v0.1.36：更新 Edge/Firefox 实测，准备 A/B 技术评审

### CI 与提交
- 本轮开始时当前 main 为 40d198fbe58c0e828904b35a7fb78b337a7442be（v0.1.36）。
- [GitHub Actions CI Run #72](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46416511900) 已成功；旧交接文档中写“Run #72 待验证”的状态已过期。这个 CI 只证明自动化测试通过，不等于浏览器真实媒体播放通过。
- 根据用户当日补充的 Edge 158 / Firefox 161 v0.1.36 日志，更新 README、START-HERE、架构、验证方案和 HANDOFF；新建 docs/AI-STUDIO-REVIEW-CN.md，供独立技术评审。保留生产仓库只读边界。
- 文档汇总提交 1253482c5225de5c98d7f3719f77ea1106640768 对应的 [CI Run #73 已成功](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46429653963)：Linux build-and-smoke 与 Windows npm test 均通过。该结果覆盖此轮全部文档，不表示浏览器真实播放通过。

### 最新用户实测
- Firefox 161：播放 API/设备注册成功；上游 codec 标记 bytevc1。hvc1/hev1 候选的 canPlayType 为 probably、MSE isTypeSupported 为 true，AAC 候选也显示 probably/true。但 episode 3、4 的 requestMediaKeySystemAccess 立即以 NotSupportedError 失败，没有进入 createMediaKeys/setMediaKeys/媒体打开。
- Edge 158：同样报告候选 MIME supported；部分 episode 4、5 运行通过 EME access、MediaKeys 创建/绑定和媒体源赋值。日志窗口结束前播放器仍为 waiting（currentTime 0、duration null、bufferedEnd 0、readyState 0），没有证明出现 loadedmetadata 或 playing。不能仅因此断言永久失败，也不能宣称成功。
- codec 候选来自 bytevc1 别名映射为 hvc1.1.6.L93.B0 与 hev1.1.6.L93.B0；完整 MP4 hvcC 尚未读取。先前 64 KiB Range probe 中 moov box 声明尺寸约 175–271 KiB，故当前 sample 不足以确认实际 RFC 6381 参数。
- 这组日志把 A 的阻塞进一步拆成 Firefox 的 EME 配置协商失败，以及 Edge 已通过部分 EME 初始化但媒体尚未证实打开。它们没有证明根因是 CORS、key 不匹配或 codec profile 中任何单独一项。

### A/B 路线决策说明
- A = 浏览器原生 video/Range + EME ClearKey 直连上游，避免自建媒体传输管线；弱点是 EME/CENC/真实 codec/操作系统支持组合。
- B = 浏览器 Fetch 直连上游的加密 Range，由浏览器本地/自有 CENC WASM 做 MP4 layout + AES-CTR 解密，再用 MSE 或经验证的其他媒体交付方式送给原生解码器；不依赖 EME，但必须实现分段、seek、请求取消、媒体初始化与内存/缓冲生命周期。
- 仓库已有 edge-cenc/cenc/layout.go 等 progressive MP4 CENC layout/AES-CTR 处理，可评估复用/移植；B 完整 browser Range→decrypt→native player 管线尚未实现和实测。现有 WASM ping 不等于真实播放。
- 更新 AGENTS.md：B 的完整产品化仍需明确 A 的可复现结论，但如果 A 被 EME/codec 平台边界明确阻塞，可经用户/技术评审推进范围受限、可回滚的 B 原型，不应无限期盲修 A。B 不得以整集 Blob 冒充 Range 方案。
- 下一步第一动作：把 docs/AI-STUDIO-REVIEW-CN.md 交给 AI Studio，获取关于 EME 配置分层、hvcC/codec 验证和 B 最小架构的意见，再决定下一段开发范围。未部署生产、未改生产路由/域名/流量。


## 2026-11-30 — v0.1.36：HEVC/MIME 支持诊断与单测修正

### 用户实测证据（v0.1.35）
- Edge 158：同一轮尝试既有 EME NotSupportedError，也有初始化后 MEDIA_ELEMENT_ERROR: Format error；后者没有 encrypted 或 loadedmetadata。
- Firefox 161：对显式 HEVC/AAC EME 候选返回 NotSupportedError。
- Edge 64 KiB Range probe 返回 206、video/mp4；样本有 ftyp:28、moov:174890/234310、hvc1、encv、sinf、schm、tenc。完整 moov/hvcC 未覆盖。
- 这些线索指向 codec 能力/格式解析阶段，但尚不足以把根因唯一归结为 CORS、密钥或缺少 HEVC 扩展。

### v0.1.36 实现
- 代码提交：3eefd457af1107788291faed46eb2c071ddc1d1f。
- 新增 playback.cenc.eme-direct.codec-support，在 requestMediaKeySystemAccess 前逐项输出 video.canPlayType()、MediaSource.isTypeSupported() 结果，并标明能力来自显式 RFC 6381、别名映射或 fallback。
- Run #69 首先暴露 codec 支持测试的正则漏掉 MIME 内 codecs 包装；修正后 Run #71 又找到浏览器回归测试仍硬编码 direct-app 缓存版本为 0.1.35。当前提交同步修正该版本断言，Run #72 需确认通过。
- v0.1.36 尚未进行浏览器实测，也尚未部署测试站。

## 2026-11-30 — v0.1.35 CI 回归修正：保留 RFC 6381 codec 大小写

- Run #65 新增单测发现显式 codec `hvc1.1.6.L93.B0` 被转小写；原因是解析 codec 字符串时过早调用 `.toLowerCase()`。
- 当前修正保留原始 codec token，仅使用小写副本匹配 H.264/HEVC/ByteVC1/AAC 别名；原样传递的 RFC 6381 断言保留。
- Run #66 仍使用修正前代码；大小写修正后的最终代码提交 `0ac7d91d5a682f6d27e524da2dee3e1937454f3c` 的 [Run #67](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46405658488) 已全绿（Windows npm test、Linux build-and-smoke）。

## 2026-11-30 — v0.1.35：修正 EME 能力协商并输出可读 MP4 box/codec 摘要

### 用户实测证据（v0.1.34）
- Edge 158 的 `requestMediaKeySystemAccess` 返回 `NotSupportedError`。核对源码后确认旧版只提供 `initDataTypes:["cenc"]` 和 `sessionTypes:["temporary"]`，未声明 `videoCapabilities` / `audioCapabilities`。Chromium 的配置选择器在两组能力均为空时会拒绝配置。参考：[Chromium KeySystemConfigSelector](https://chromium.googlesource.com/chromium/src/+/main/third_party/blink/renderer/modules/encryptedmedia/key_system_config_selector.cc)、[MDN requestMediaKeySystemAccess](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/requestMediaKeySystemAccess)。
- Firefox 161 的相同版本已完成 EME access、MediaKeys 创建/绑定和媒体源设置，但原生 video 在 `encrypted` / `loadedmetadata` 前报 code 4。第 3–6 集 Fetch Range probe 均为 HTTP 206、`video/mp4`，首 box 为 `ftyp`、brand 为 `isom`；Range 总长度约 8.61 MB、5.38 MB、8.44 MB、6.75 MB。该证据不证明 video 元素自身读取成功或实际编码受支持。
- v0.1.34 CI Run #64 已通过：[Run #64](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46400556038)。

### v0.1.35 实现
- 代码提交：`0e763256f62c115bd469a8d8a9d277036abca641`，提交信息 `fix: declare EME codec capabilities and expose MP4 layout diagnostics v0.1.35`。
- API 将当前所选流的 codec 放在播放信息顶层，前端把它传入 ClearKey helper。
- EME 请求补充非空 `videoCapabilities` / `audioCapabilities`，识别 RFC 6381 字符串及 H.264、HEVC/ByteVC1、AV1、VP9、AAC 常见别名；未知标签使用 H.264/AAC 作为协商基线，不能据此断言实际编码。
- 新增 `playback.cenc.eme-direct.eme-config`，记录 codec 与内容类型能力字符串，不含媒体 URL、ClearKey 或响应正文。
- MP4 有界采样返回标量 `topLevelBoxTypes`、`topLevelBoxes`、`boxMarkersSeen`、`codecMarkersSeen`，修正 DEBUG 忽略数组的问题；仍最多读取 64 KiB，并在探测结束取消响应体。
- 增加 ClearKey 配置和 ISO-BMFF 摘要单元测试，更新静态契约检查、版本号与资源缓存版本。
- 最终代码提交的 v0.1.35 CI [Run #67](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46405658488) 已全绿。独立测试站是否已部署 v0.1.35 尚未确认。
- 本轮没有修改生产仓库、生产 Pages、DNS、Worker routes 或正式流量。

## 2026-11-30 — v0.1.34：Edge EME 初始化阶段与 MP4 首段诊断

- 用户提供 Edge 158 / v0.1.33 日志：有 `playback.cenc.eme-direct.start`，后续却没有 `configured`、`media-open-failed` 或 probe 事件；当前日志没区分 Key System / MediaKeys 初始化的各个 await 阶段。
- v0.1.34 对 `requestMediaKeySystemAccess`、`createMediaKeys`、`setMediaKeys`、媒体源设置和可选初次播放分别记录 started/completed；失败时记录阶段名与异常名称，应用层补 initialization-failed，避免初始化错误只显示 toast、不进入 DEBUG。
- code 4 后的 probe 扩为 `Range: bytes=0-65535`，最多读取 64 KiB 并取消余下正文，输出 Content-Range、长度、首个 ISO-BMFF box、major brand、top-level box 与常见 CENC box marker 摘要，不保存视频片段、完整 URL 或签名参数。
- 开始播放日志前即设置 `crossOrigin=anonymous` / `referrerPolicy=no-referrer`。两个 ClearKey JS 镜像同步，新增头部样本与 EME 阶段日志回归断言。
- v0.1.32 Run #57 和 v0.1.33 Run #46397664623 之前已通过；v0.1.34 代码提交 `fcf77263657880a18d7859e70ea747099416eade` 的 [CI](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46400062564) 正在运行。生产仓库、生产 Pages、DNS 和 Worker routes 未修改。
- 下一步：确认独立测试站已经部署 v0.1.35 后，在 Edge 复测 EME 阶段，再用 Firefox 对照 MP4 box/codec 摘要。默认 CF/WASM Range 解密继续作为稳定模式；路线 B 与全直连保留为独立实验。

- 本轮 CI 首次发现 `tests/browser-client.test.mjs` 仍有一个转义正则硬编码 v0.1.32（检查 `/direct.html` 的 `direct-app.js` 缓存版本）。该断言已对齐 v0.1.33；之前的失败不是应用代码或运行时 smoke 失败。

## 2026-11-30 — v0.1.33：追查路线 A 的上游 HTTP 403

- 用户已在测试站真实运行 v0.1.32。第 3–6 集均取得播放模型和 ClearKey，但随后媒体 error code 4、没有 EME `encrypted` 或 metadata；单字节 Range 探测每次都可被 CORS 读取，却返回 HTTP 403、`Content-Type: video/mp4`、Range 未返回 206。
- 这个结果指向上游拒绝浏览器媒体请求，而不是“浏览器无法读取 CORS 响应”。403 的触发条件尚未确定；Referer/请求上下文是待验证假设，不是已证实根因。
- v0.1.33 对原生视频元素与单字节 Range Fetch 探测显式应用 `referrerPolicy=no-referrer`；probe 增加仅含最终主机名的 `responseHost` 和 `httpFailureClass`，用于判定是否仍收到 403，同时不输出签名 URL/查询参数。DEBUG 现在将 403 作为错误级别显示。
- 单元测试新增 no-referrer 请求选项、403 分类、最终 Host 只记 hostname、不泄漏 URL/query 的检查。版本与缓存 query 同步到 0.1.33。
- v0.1.32 的 GitHub Actions Run #57 全绿，但它不能代表 v0.1.33 CI；当前补丁提交的 CI 与独立测试站部署仍需确认。未触碰生产仓库、生产 Pages、DNS 或 Worker route。
- 下一步：确认 v0.1.33 CI/测试站版本后同集复测路线 A；如仍 403，对照默认 CF Range 解密模式是否能从相同源读取媒体。若只有 CF 路径成功，先记录路线 A 的上游请求限制，不提前把路线 B 当作已经能绕过它。

## 2026-11-30 — v0.1.32：增加 EME 直连媒体失败后的 CORS/Range 诊断

- 用户提供 Firefox 161 / Windows 实测：混合 API 与多集预解析全部成功，路线 A 获得上游媒体 host `v3-reading-video.qznovelvod.com` 和有效密钥；HTMLMediaElement 随后报 code 4 / `Failed to open media`。此前日志没有 `encrypted` initData 事件，因此问题发生在媒体打开或 EME initData 暴露阶段，CORS 是重点排查项但还不是已证实根因。
- 播放诊断由单一 `eme-direct.ready` 改为阶段化事件：`configured` 只代表 EME/URL 配置完成；`encrypted` 代表收到 initData；`media-opened` 代表收到 loadedmetadata；`media-open-failed` 记录错误码、crossOrigin、canPlayType、initData 与 metadata 状态。
- code 4 触发一次单字节 Range CORS 探测：`GET Range: bytes=0-0`、`mode=cors`、`credentials=omit`、`no-store`；拿到响应头后立即 abort/cancel，不读取视频正文。只输出媒体 host、HTTP 状态、Content-Type、Range 是否返回 206 和泛化失败类别，不保留签名 URL。
- 新增无网络单测，验证探测使用 CORS + 单字节 Range、响应后取消、成功/失败诊断不泄露 URL 或 Fetch 错误文本。版本统一到 0.1.32。
- GitHub Actions [Run #57](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46393712263) 已全部通过：Windows npm test、静态检查、Pages Functions / Workers 构建与两边运行时 smoke。此前 Run #54–#56 的失败都由旧测试断言造成，现已修复。
- 本轮仍未拿到真实浏览器的 0.1.32 CORS-probe 结果，也未验证新版本测试站的实际播放。CI 成功不能代替 EME/CENC 实机验收。生产仓库与正式路由未修改。

## 2026-11-30 — v0.1.31：增加 CENC 路线 A（原生 EME 直连媒体）

- 用户确认开发顺序：先实现 A，真实成功后再推进 B；全直连始终独立保留。混合模式内提供兼容路线和 A 路线，供并行比较。
- 主页设置新增 CENC 路由选择，默认 CF Range 解密兼容模式；路线 A 通过 CF 获取播放模型/短时密钥，浏览器用原生 EME ClearKey 直连上游视频正文。
- API 直接播放与多集预解析都支持 `mediaMode=eme-direct`，返回信息附带 no-store/no-referrer。Route A 不依赖 `BXG_MEDIA_SECRET` 创建媒体代理 token，不经过 CF 视频正文代理，不执行 CF 整段媒体预热；在浏览器内存使用 ClearKey，不写入 DEBUG、localStorage 或观看历史。
- 增加 EME 错误诊断与 cleanup、API 路由合同 helper 和自动化测试。路线 B（浏览器本地 Range/WASM CENC）先列为真实验证后的下一阶段，不声明已完成。
- 首次提交触发后的 CI 状态待核对；真实 EME/CENC、上游 CORS、连续播放、切集/seek、独立测试站部署尚未验证。生产仓库与正式路由未修改。

## 历史开发日志 — v0.1.30：增加每设备播放缓存设置

- 用户反馈：Android 当前似乎恢复；iOS 播放数集后又失败；桌面播放略有卡顿。用户希望不再为每个缓存集数修改常量、重新编译发布，而是通过设置界面动态调整。
- 主页顶部加入「⚙ 设置」入口。三个配置项互相独立：CF 后台预解析（0–6 集）、CF 后台整段 CENC 媒体预热（0–3 集）、浏览器隐藏 video 预加载（0–2 集）。
- 配置存入当前浏览器 profile 的 localStorage；设备分类识别 iOS/iPadOS、Android、Desktop。首次推荐：手机 (解析2/媒体预热1/浏览器0)，桌面 (3/1/1)。用户可以手动修改并恢复按设备类型推荐值。
- 前端保存后即时影响当前播放的后续预取：设置改变会增加 generation、清理旧的后续解析缓存并重新排队；旧在途请求不能取消，但返回结果不会覆盖新配置。浏览器预加载调整立即同步隐藏播放器集合。
- CF 请求 payload 显式传递 `edgePrefetchCount` 与 `mediaWarmCount`。服务端 `functions/playback-prefetch-options.js` 去重/过滤 episode IDs，强制解析最大 6 集、媒体预热最大 3 集，且媒体预热数不超过本次解析集数；预解析数为 0 时不执行 SDK 调用，媒体预热数为 0 时不下载 CENC 整段媒体。
- CF 整段媒体预热仅针对受保护 CENC，既有每媒体 32 MiB 上限保留；普通非保护流只预解析播放地址，不额外整段下载。浏览器预加载受 Safari/iOS 控制，`preload=auto` 是提示，不能保证浏览器完整缓存。
- 新增 `tests/playback-prefetch-options.test.mjs`，覆盖解析/预热独立数量、0 关闭、服务端硬上限、非法/重复 ID 清理和向后兼容；Pages/Workers smoke 都验证 0 配置返回空结果。
- GitHub Actions Run #43（commit `484cb776a14d71a4cade912aeb42458fb430feb3`）成功：Linux 静态/SDK 测试、Pages Functions bundle/runtime、Workers bundle/runtime、Windows npm test 全部通过。链接：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46360765971。
- 尚未核实独立 Pages 测试站部署版本；不声称真实 iOS/Android/桌面浏览器体验已经改善。生产仓库、生产 Pages、域名与正式 Worker route 未修改。

# 开发日志 — 贝小果 Next

## 2026-11-30 — v0.1.29：关闭 CF 多集预取并增加全直连凭据诊断

- 用户授权同时排查混合模式后续集 503/运行时异常和全直连长期无法加载。仅修改 Next 实验仓库；生产参考仓库及生产 Pages/DNS/Worker route 均未触碰。
- CF 端双重关闭：浏览器端 EDGE_PREFETCH_COUNT=0，播放时写入 `playback.edge.prefetch.disabled`；Pages/Workers 共用的 `/api/v1/prefetch` 入口立即 fail-closed，POST 返回 410 `PREFETCH_DISABLED`，非 POST 返回 405。入口不读取 episodeIds，不调用 SDK resolvePlayback，不执行 CENC 整段媒体缓存预热。
- 保留正常单集 `/api/v1/play/:episodeId`、CENC 媒体会话、按需 Range 解密和媒体缓存读取。预热函数/缓存填充 helper 保留，但当前多集预取入口不可达它们。
- 全直连 Fetch 增加显式 `include` / `omit` 模式；默认仍为 include，DEBUG 切换后更新 sessionStorage、重新创建 SDK client 并重试推荐。omit 不发送/接收跨域 Cookie，但并不绕过 OPTIONS。设备注册的二进制 Content-Type、自定义协议头不删除，避免破坏 SDK 协议。
- JS Go/WASM bridge 捕获调用过程的底层 Fetch transport error，并将错误文本附到 SDK 调用异常，方便判断设备注册是否仍卡在浏览器 Fetch。
- 回归测试：浏览器 client tests 覆盖 prefetch=0、凭据模式 include/omit 和非法输入默认 include；静态检查确保后端分支 410、没有 SDK resolve/prewarm 调用；Pages 与 Workers 本地 runtime smoke 对预取 endpoint 实测 410。
- CI Run #41 成功（commit `ec70c23410d69a2b42fa325a6aeab98a9f9461cd`）：Linux build-and-smoke 与 Windows npm test 均通过，包括 Pages Functions bundle/runtime、Workers bundle/runtime。详情：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46355286858。
- Run #40 的代码先行提交只包含核心实现，静态检查器仍处于旧版并要求 EDGE_PREFETCH_COUNT=6，因此失败；随后补充新的静态检查和 smoke 后，Run #41 完整通过。Run #40 不代表当前最终提交失败。
- 独立 Pages 测试站当前实际部署 SHA 未核实；当前外部检查未能读到测试站内容。CI 通过不等于 Pages 已部署，也不证明真实浏览器 CORS、匿名设备注册、媒体 CDN/EME 播放成功。下一步真实验收应对同一浏览器先测 include，再测 omit，并检查 Network OPTIONS 与 DNS/TLS。

# 开发日志 — 贝小果 Next

## 2026-11-30 — v0.1.27：全直连自动尝试与分层 DEBUG

- 用户提供 v0.1.26 全直连诊断包：WASM 初始化与 IndexedDB 读取成功，设备注册 POST 两次都以 TypeError: Failed to fetch 结束，SDK 的 discover 随后失败。日志没有暴露 HTTP Response，因此不能仅据此断言 CORS。
- 交互调整：/direct.html 初次进入后自动执行一次 discover；从默认模式切换过去也会自动尝试。保留显式重试按钮，防止请求重入；失败提示直接展示错误与 DEBUG 引导。
- 传输诊断增加每页运行 ID/序号/耗时、requestId 关联请求/响应/正文读取/错误、跨域和预检可能性依据；增加 WASM 初始化阶段、CSP、在线/离线、页面可见性、网络能力、播放缓冲与播放倍率信息。
- 预检提示只是根据请求方法和头部的启发式判断。浏览器 JS 不能读取被跨域策略拦截的 OPTIONS 结果；仍需结合 DevTools Network 核验。未给全直连引入 CF 代理静默回退，也未修改正式生产仓库或路由。
- 自动化覆盖补充了自动启动契约、requestId 关联、预检可能性与静态版本检查。代码提交后的 CI 与测试站部署情况以实际结果为准。

# 开发日志 — 贝小果 Next

## 2026-11-30 — v0.1.26 CI 通过：全量 CF 迁移与双模式 smoke

- 功能迁移提交：`fead6cbc9de39cd13baa2a0e23dcfef0c3a0b5ba`。首轮 CI Run #46336425079 发现静态检查器版本变量声明顺序与 Next Worker 名称断言仍沿用旧项目值。
- 修复提交：`3ea04b84aec5a493ba9d1ed3131f2c4a4c16d04b`，更新 scripts/check-static.mjs 并记录完整 CI。
- CI Run #46336596178 成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46336596178。Linux 构建与 smoke、Windows npm test 全部通过；包括 SDK Go 测试、服务端/浏览器 WASM 构建、媒体/图片测试、Pages Functions bundle/runtime smoke、Workers dry-run/runtime smoke 与双模式 DEBUG 测试。
- 证据范围：这证明 Next 代码在 Linux/Windows CI 与本地 Pages/Workers 运行时可构建启动；不证明用户浏览器已访问真实上游、不证明 CORS/Cookie/实际视频播放，也不等于 Pages 部署完成。生产仓库和生产路由未修改。


## 2026-11-30 — v0.1.26 首轮 CI 纠错：静态检查初始化顺序与 Next Worker 名称

- 首轮 CI Run #46336425079 运行到 Static checks and SDK smoke test 时失败。真实失败点不是 SDK 或 WASM 编译：SDK 仓库完整 Go 单测通过，服务端 WASM、浏览器直连 WASM、HEIC 资源和静态文件生成均成功。
- 静态检查器的新增全直连资源版本断言先使用了 version，后面才声明，导致 ReferenceError: Cannot access 'version' before initialization；同时迁自生产版的 Worker 名称断言仍要求旧名 beixiaoguo-cf-worker。已把 VERSION 读取移到检查器开头，并更新为 Next 专属名称 beixiaoguo-cf-next-worker。
- 修复提交后将重新运行完整 CI；该修复只调整 Next 的静态检查与文档，不接触生产仓库或部署配置。


## 2026-11-30 — v0.1.26：迁入 CF 完整链路并加入直连等级 DEBUG

- 用户实测 v0.0.6 点“加载推荐”时在 log5-applog-lq.fqnovel.com/service/2/device_register/ 收到 transport failure。已确认这个路径是浏览器 WASM SDK 直接访问匿名设备注册端点；上一版把浏览器 Fetch 错误压成通用 transport failure，未留下足以区分 CORS/预检/TLS/DNS 的本地证据。具体浏览器根因尚待新 DEBUG 记录证实，不能仅凭通用错误断言 CORS。
- 按用户决定，将维护仓库 xiaobei206/beixiaoguo-CF 当前 main 的完整可运行 Pages/Workers 实现、主页、API Handler、匿名 SDK/WASM 构建、图片回退、播放会话、Range/CENC 解密和现有调试系统迁入 Next。迁移参考维护仓库 SHA 4cc804372eaceb9187b890a3f5bffcd9db11de6b，生产仓库只读，未修改。
- 连接等级用同站页面切换：混合模式（默认基线）通过 CF 处理匿名 API/设备注册，普通非受保护媒体仍尽量直连，受保护 CENC 由边缘解密；全直连试验位于 /direct.html，浏览器直接运行 Go/WASM SDK 访问 API/设备注册并把媒体交给浏览器本地播放器。主页面 DEBUG 可一键进入全直连试验，实验页 DEBUG 可切回混合模式。
- 为全直连增加传输事件回调：记录目标 host/path、query 参数名、请求方法/头名称/body 字节数、耗时、浏览器错误名/原始错误文字，以及浏览器实际暴露的 CORS/Range/内容类型响应头；同时记录 IndexedDB 档案读写状态、SDK 阶段、JS 异常和视频的 ready/network/error 状态。不会把 Cookie、签名头、完整签名 URL 或内容密钥作为诊断日志字段。
- 更新包版本、静态资源缓存号、构建脚本、测试、架构和交接文档。独立测试站尚未部署；新版真实浏览器上游请求和播放结果待 CI 与测试站分别验证。


## 2026-11-30 — v0.0.6 CI 通过：匿名客户端构建与测试全部成功

- 提交 `46d4d5f0267cc9bc91f25e2805bf656b7765d024` 的 GitHub Actions Run #46334370660 完整成功。
- 已通过 go vet ./...、go test ./...、npm run build、所有 JS 语法检查、openhongguo SDK WASM smoke test、CENC WASM smoke test 与 npm test（7/7 tests）。
- 这证明构建与自动化测试通过，不代表真实浏览器的匿名 API/CORS/Cookie、实际上游播放模型、媒体 Range 或 EME/CENC 连续播放已经验证；尚未部署独立测试站。


## 2026-11-30 — v0.0.6 CI 修复：修正 IndexedDB 注入式实现断言

- 第二轮 CI 的 Go vet/test、静态构建、SDK WASM 编译、CENC WASM 编译及两项 WASM smoke test 均通过。
- Node 测试有一条测试契约把 `indexedDBImpl.open` 错写成 `indexedDB.open`；运行代码支持传入的 IndexedDB 实现，修正断言后再跑完整 CI。


## 2026-11-30 — v0.0.6 CI 修复：WASM 编译前解析模块依赖

- 第一轮 CI 的 go vet 和 go test 通过；SDK WASM 交叉编译首次触发时发现主机架构的检查没有生成 SDK 所需的 go.sum，因此在 npm build 中断。
- 调整 build-openhongguo-wasm.mjs：先执行 go mod tidy，解析包含 js/wasm 构建标签的 SDK 依赖并生成必要校验和，再编译浏览器 WASM。下一轮 CI 需重新确认完整构建与测试结果。


## 2026-11-30 — v0.0.6：从手工诊断器转回匿名客户端主线

- 纠正上一版方向：旧诊断器不再作为产品主页面，替换成贝小果匿名浏览器客户端入口；主流程不再要求用户粘贴媒体 URL。
- 添加 github.com/beilunyang/openhongguo v0.4.1 Go/WASM bridge，暴露真实匿名 discover、search、getSeries、listEpisodes、resolvePlayback 等 SDK 方法。客户端创建不发送业务请求，用户主动加载/搜索时才开始上游读取。
- 添加浏览器 Fetch transport 与 IndexedDB ProfileStore。浏览器 Fetch 不允许脚本手工指定 Cookie，也不暴露 Set-Cookie，因此 transport 依赖浏览器 cookie jar，并用本地 sentinel 防止已注册档案因不可读 ttreq 被每次重新注册；这项处理仍需在真实浏览器验证跨站 cookie/CORS。
- 添加本地收藏与观看历史、短剧详情/分集 UI、非加密直连播放以及临时 EME ClearKey 受保护流尝试。播放模型与密钥不进入收藏/历史。
- 构建链路新增 openhongguo SDK WASM 编译与 smoke test；更新 CI 自动化入口，删掉旧诊断主页面脚本、样式和针对旧 UI 的测试。
- 自动化/CI 结果须以本提交触发后的实时 GitHub Actions 为准。当前真实浏览器 API、跨站 cookie、实际媒体播放、EME/CENC、seek/连续性均未证明。未更改生产仓库、生产站点或路由。


## 2026-11-30 — 同步 v0.0.5 综合运行按钮的回归契约

- 将测试中对旧版单项按钮监听器的固定字符串断言，更新为新版的防重入事件处理器形式；不改变运行逻辑。
- 与综合诊断器一起维护测试契约，避免旧事件绑定断言造成误报。


## 2026-11-30 — 诊断器 v0.0.5：一键综合运行与脱敏汇总

- 新增综合诊断总控，把媒体 Range、两个只读 API、浏览器能力与 CENC WASM ping 收束到一次操作；单项失败时继续执行其他独立类别。
- 支持每行一条媒体 URL，最多 5 条。默认只补测缺失的 1 MiB 远端偏移；全量模式按样本串行执行 3 个 1 KiB Range，最多 15 次请求，每次最多读取 1024 字节，间隔 250 ms，不并发且不读整集。
- 单项测试入口保留。综合流程结束清空批量输入与活动媒体地址；导出 schema v5 使用字段白名单，并单独列出既有历史 6/6 证据。
- 新增 UI/报告自动化契约测试；版本标识与静态缓存参数统一为 0.0.5。推送后仍须核对该功能提交触发的 GitHub Actions；CI 不代表 Pages 已部署，也不代表真实 CENC 播放成功。


## 2026-11-30 — 三样本 Range 全通过，加入远端偏移与 CENC WASM 原型

- 用户提供 6 次真实浏览器结果，覆盖 3 个不同样本编号。全部 HTTP 206、无重定向、最终 Host 为 `v3-reading-video.qznovelvod.com`、每次正文 1024 字节、Content-Length 1024、Content-Range 与请求区间完全一致；文件总长度分别为 24,371,281 / 9,462,706 / 13,610,636 字节；6 次耗时为 29、24、354、30、320、24 ms。结论限定在三个当前有效 URL 的开头与近端非零偏移。
- Range 诊断器添加远端偏移 `bytes=1048576-1049599`，供用户手动测试每部剧集约 1 MiB 处的字节定位。仍是每次点击一个 1 KiB 请求，未增加自动批量。
- Next 新增 `internal/cenc/layout.go` 与从同一项目现有 CENC parser 复制的确定性 Go tests；保留 progressive MP4 / CENC AES-CTR 原有实现的支持边界。新增 `cmd/cenc-wasm`、`scripts/build-cenc-wasm.mjs`、`scripts/smoke-cenc-wasm.mjs` 与 `assets/cenc-runtime.js`。
- `npm run build` 在静态白名单构建后生成 `dist/assets/cenc.wasm` 和 `dist/assets/wasm_exec.js`；构建脚本对 Go 版本作最低版本检查，缺少 Go 的 Linux x64 构建会下载固定版本并验证 SHA-256。CI 新增 Go vet/test、WASM 编译及 API ping smoke test。
- 页面新增用户手动触发的 CENC WASM runtime 自检。它只加载本站的 WASM/Go runtime 并调用 ping，不请求上游、不要求输入 key；它不能证明真实节目已解密。
- 脱敏 JSON 升至 schema v4，新增 CENC runtime 自检结果的字段白名单；仍不导出 URL/query、媒体正文或内容密钥。更新交接、架构、协议、部署和验证文档。
- API Fetch TypeError 仍待 DevTools Network 证据；远端 1 MiB Range、WASM 在目标浏览器实际加载以及真实内容解密/播放尚未验证。功能提交 `08d01d953299cb14d16b06cc8e6dc581e9688338` 对应 CI Run [#46325814846](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46325814846) 已全部通过：Go vet/test、静态构建、Node 语法检查、WASM runtime smoke test 与 16/16 Node 测试。


## 2026-11-30 — Range 非零偏移验证工具与单请求样本记录

- 用户提供真实浏览器结果：`v3-reading-video.qznovelvod.com` 的 `bytes=0-1023` 返回 HTTP 206，Content-Range `bytes 0-1023/5601779`，Content-Length 1024，JavaScript 读到完整 1024 字节，耗时 136 ms，无重定向。记录为“单个 URL 的开头区间精确通过”，不推广到其他 URL 或非零偏移。
- 新增 `assets/media-range.js`，统一定义文件开头 `0-1023` 与非零偏移 `1024-2047`，对 Content-Range、Content-Length 和实际正文长度做独立校验。
- 诊断 UI 增加样本编号与区间选择；每次用户点击只发起一个 Range 请求。用户手动换 URL、切区间并累计最多 20 条脱敏结果（5 个样本 × 2 个区间可覆盖常规验证，额外记录可用于重试），不自动批量请求。
- 脱敏报告 schema 升至 v3，使用字段白名单保存样本编号、字节区间、Host、状态和可读响应头，不保存 URL/path/query/正文。
- 扩展静态构建白名单、CI 语法检查与单元测试；同步更新实测表、README、协议、交接文档和本日志。
- 测试和 CI 结果在本轮代码提交后核对；真实非零偏移、其他剧集和线上部署仍待用户设备实测。

- 首次 CI Run [#46285730433](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46285730433) 中，构建和语法检查通过，15/16 测试通过；唯一失败是验证文档未包含测试要求的连续短语“真实媒体 URL”。已在后续文档提交 `fbdf47ccb514f8e2412598e512b6aad664b99409` 补回。对应 CI Run [#46285872321](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46285872321) 全部通过：build、4 项 JS 语法检查和 16/16 测试成功。

- GitHub Actions Run [#46285730433](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46285730433) 对提交 `3372bd2165486e4e98689c048497a56d12beb317` 的结果：静态构建、build script/probe/report/media-range 的 Node 语法检查全部通过；16 项测试中 15 项通过。唯一失败是文档契约断言 `validation.includes("真实媒体 URL")`，新文档写成“真实的 HTTPS 媒体 URL”导致固定短语不连续，不是运行时代码失败。已在验证说明补回原样短语，修正文档后会重新触发 CI。


## 2026-11-29 — 探测器 0.0.2 校准修订 CI 通过

- 功能/测试提交：`3c5b1482cc7ef60fe5f373e60061fe788d3648af`。
- GitHub Actions Run [#46281938674](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46281938674) 成功，`npm run build`、`node --check`（build script / probe / report）和 `npm test` 均通过。
- 修订内容：媒体 Range 使用旧版代理的 Accept 并设置 no-referrer；显示最终响应 Host/重定向状态；限制实际读取正文计数为 1 KiB；非 206 响应体全部取消；可读的 Content-Range 与请求区间不一致时不判成功；脱敏 JSON schema v2 仍只输出允许字段。
- 这只是 Node 自动化测试和静态构建验证，未触碰 Cloudflare 控制台，也未确认测试站已经部署 0.0.2；上游真实 Range 仍需在更新部署后用新鲜 URL 实测。

## 2026-11-29 — 同步媒体 Range 测试契约与验证文档短语

- Run [#46281672270](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46281672270) 中 9 项自动测试通过、2 项失败：
  1. 媒体 Range 测试仍断言旧版注释短语 `probe does not download a whole video`；新实现为所有非 206 响应取消响应体，不仅针对 200，使用了新提示 `probe only needs status and exposed headers`。
  2. 验证文档测试要求精确短语“真实媒体 URL”，上一版重写实测限制段时误删了这个契约短语。
- 已将第一项改为检查新提示，将第二项在结果限制说明中明确补回“真实媒体 URL”。探测器业务逻辑没有进一步变化。
- 针对这一修正的 CI 尚待核验；真实媒体 Range 仍未重新实测。

## 2026-11-29 — 修正媒体 Range 回归断言的正则解析错误

- 探测器改动提交 `61792874d2654aed1e68765fa3591557baae4fd1` 对应 CI Run [#46281463269](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46281463269) 失败。日志明确显示 `npm run build` 和 JavaScript 语法检查均通过，失败仅发生在 `npm test` 加载 `tests/direct-probe.test.mjs` 时：Accept 头测试的正则表达式对斜杠做了错误的双重转义，造成 `SyntaxError: Invalid regular expression flags`，业务测试还没运行。
- 已将该项及相关固定字符串条件改为 `String.includes` 断言，避免在测试用例里再次引入不必要的正则转义。此修正不改变浏览器探测逻辑。
- 修正后的 CI 结果待新提交运行确认；真实媒体 Range 仍未重新实测。
## 2026-11-29 — 首轮媒体 Range 返回 HTTP 403：校准浏览器请求条件

### 用户提供的真实浏览器结果
- host `v3-reading-video.qznovelvod.com`，HTTP 403，约 189 ms，媒体字节 0；Content-Type `video/mp4` 可读，Content-Range/Content-Length/Accept-Ranges 显示“未暴露/无此头”。
- 结论只记录为“浏览器收到可读的 403 拒绝响应，原因未知”。头部未暴露不能证明源站没返回，也不能据此认定 Range 不支持。
### 校准
- 对照旧版生产仓库媒体读取函数，服务端 fetch 使用 `Range` 与 `Accept: video/mp4,application/octet-stream;q=0.9,*/*;q=0.1`，并未显式发送 Referer。Next 原探测只指定 Range，因此存在请求条件差异。
- Next 0.0.2 探测现匹配该 Accept，设置 `referrerPolicy: "no-referrer"`，并展示请求 Host、最终响应 Host、是否重定向，帮助区分动态 CDN 重定向。报告 whitelist 只包含主机名、布尔值、固定请求配置标识与选定的响应头，不含 URL/query/正文。
- 可读 Content-Range 若与 `bytes 0-1023` 不一致，会把结果标记为不通过。正文计数上限为 1 KiB；非 206 响应体全部取消，不读取整集或错误正文。
- 静态资源缓存参数、模块导入查询参数、页脚诊断器版本统一升至 0.0.2。
### 验证与后续
- 自动化测试/CI 需在提交后核验；CI 不代替真实上游网络验收。
- 下一步：Next 更新部署完成后，从贝小果正常播放流程重新复制新鲜 URL，立即重测；若仍 403，再对 3～5 个新鲜 URL 抽样。完整签名 URL 只留在用户本机，不得发送聊天或提交 GitHub。

## 2026-11-29 — 修复验证文档契约断言并核验 CI

- 文档测试在 `tests/direct-probe.test.mjs:129` 断言 `docs/direct-connect-validation.md` 必须包含精确短语“真实媒体 URL”。第一版实测记录改写了这几个字，导致自动测试失败；这不是浏览器探测或构建代码失败。
- 已在提交 `40c0ce30778e2d89fc7859994a0f7da0e6fdd64f` 恢复该短语。最新已核验 CI Run #14 通过：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46277483451。
- 同步更新 HANDOFF，明确后续文档提交仍需检查它们自己触发的 CI。真实媒体 Range 结果尚未取得。

## 2026-11-29 — 记录首轮浏览器 API 探测结果，推进媒体 Range 实测

- 根据用户粘贴的诊断器结果，主 API 的 GET + 无效自定义头探测返回 Fetch TypeError，耗时约 98 ms；备用播放 API 同样返回 TypeError，耗时约 120 ms。
- 明确记录为“浏览器未向 JavaScript 暴露响应，根因未确认”。缺少 DevTools Network 的 OPTIONS/GET 结果和 Access-Control-Allow-* 响应头，不能断言已证实 CORS。
- 记录能力快照：安全上下文为是；MSE 可用、MMS 不可用；示例 hvc1/hev1 在 MSE 中有支持声明；原生 video HEVC 为 probably；WebCrypto AES-CTR 成功；OPFS、Service Worker API 存在；MediaCapabilities 示例 supported/smooth/powerEfficient 均为 true。浏览器版本、系统与测试 Origin 未提供，这些示例结果不代表真实片源可播放。
- 媒体 URL 区仍显示等待手动测试，故当前没有媒体 Range 结果。下一步优先对 3～5 个当前有效的媒体 URL 做 1 KiB Range，观察 206、正文可读性和关键响应头；原始播放 URL 不得进入聊天或 GitHub。
- 同步更新 `docs/direct-connect-validation.md` 与 `HANDOFF-CN.md`，保持实测表、交接状态与用户反馈一致。
- 本次更改仅为记录诊断结果与下一步，不实现 SDK、CENC 管线或播放器。最初的文档提交触发契约测试失败，原因与修复及 Run #14 结果记在下一条日志。

## 2026-11-29 — 完成交接入口中的部署教程索引

- 补充 START-HERE-CN.md 的必读列表，确保新对话能够发现 docs/WORKERS-AND-PAGES-SETUP-CN.md；README 和 HANDOFF 也已指向该教程。
- 前一功能提交 6b34dafcc3596f90451e2069c80ab5c1acd0b36b 的 Run #8 已成功。当前文档索引提交会触发新的 CI，需以最新 main 的 Run 为准。

## 2026-11-29 — 补齐 Pages / Workers 部署教程与安全构建目录

- 新增 docs/WORKERS-AND-PAGES-SETUP-CN.md，基于 Cloudflare 官方文档整理 Dashboard 创建流程、GitHub 集成、Pages 构建设置、Worker 独立部署、Pages Functions 替代方案、验证与回滚方式。
- 明确当前 Next 阶段仅需独立 Pages 测试站，不应为了“两个都建”而提前创建没有业务用途的 Worker。
- 新增 scripts/build-static.mjs 与 npm run build，使用白名单将 index.html 与 assets 下三个浏览器文件复制到 dist/；不把仓库根目录下的测试、规则、交接文档公开部署。新增 .gitignore 忽略 dist/。
- 更新 CI，先构建安全静态目录，再检查 JavaScript 语法并运行单元测试；新增构建白名单测试。
- 教程仅说明资源创建流程；没有实际操作用户的 Cloudflare 控制台，也没有声称已经完成线上部署。
- 功能提交 6b34dafcc3596f90451e2069c80ab5c1acd0b36b 对应 CI Run #8 已完成并成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46275778593；该文档同步提交会触发新的 CI，交付前仍需核对最新 Run。

> 采用追加式日志；最新条目写在最前面，不覆盖历史事实。明确区分自动化测试与真实浏览器实测。

## 2026-11-29 — 修正脱敏报告测试并加强 CI 语法检查

- 初版增强诊断器触发 CI Run #6 失败：8 项中 7 项通过；失败原因是测试将对象直接传入 assert.doesNotMatch（该断言需要字符串），属测试写法错误。
- 已将脱敏报告的检查改为验证对象键白名单，仍确保输入中的完整 URL、query、body 和 token 不会进入导出 JSON。
- CI 增加 Node 语法检查步骤，分别检查 assets/probe.js 和 assets/report.js，然后运行 npm test。
- 本次修订后的 CI 尚待核验。真实浏览器上游与媒体播放仍未测试。

> 采用追加式日志；最新条目写在最前面，不覆盖历史事实。明确区分自动化测试与真实浏览器实测。

## 2026-11-29 — 增强阶段 0 诊断器

- 对当前探测页进行面向架构决策的增强，而非提前进入完整 SDK 或播放器重构。
- 增加手动浏览器能力探测：MSE、ManagedMediaSource、示例 HEVC codec 支持、渐进式 video 的 canPlayType、MediaCapabilities 示例、WebCrypto AES-CTR、OPFS 与 Service Worker API。
- 媒体 Range 结果展示 JS 实际可读的 Content-Range、Content-Length、Accept-Ranges 和 Content-Type，帮助区分正文可读与响应头可读。
- 新增 assets/report.js，使用显式字段白名单生成脱敏 JSON；导出不含完整媒体 URL/query、响应正文、Cookie、token 或内容密钥。为白名单做单元测试。
- 将 Fetch 超时保持到响应体读取结束，避免只对首个响应头等待超时而正文读取无限挂起。
- 明确 API 目前只做 GET + 无效签名头探测，不等于 SDK 实际 POST/gzip 请求。
- 新增/扩展自动化测试，覆盖能力检测、脱敏报告及 Range 响应头可读性。
- 本次提交后的 CI 结果需在交付前重新核验；自动测试不会验证真实红果 CORS、媒体解密或播放。
- 真实浏览器测试仍未取得。下一步为独立 HTTPS 部署和 3～5 条动态媒体 CDN Range 抽样，再依据结果确定混合/全直连路线。

## 2026-11-29 — 统一架构和真实网络验证文档

- 统一 docs/architecture.md 与 docs/direct-connect-validation.md，区分 preflight、Fetch 正文可读、SDK 请求、媒体 Range、CENC、播放器和设备实测。
- 最近一次在该迭代开始前已知的 CI Run #4 成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46272367127。
- 补充结果矩阵与判读规则，避免将 TypeError 直接认定为 CORS、将 206 误判为正文可读、将 CI 通过误判为播放成功。
- 浏览器真实结果仍未知。

## 2026-11-29 — 无缝接手文档与开发边界补齐

- 新增 START-HERE-CN.md，规定用户只需说“接手 https://github.com/xiaobei206/beixiaoguo-CF-next 开发”即可让 GPT 自行读取仓库并接手。
- 明确生产维护线与 Next 重构线分工，Pages/Workers 是部署组件，不是额外产品线；Next 初期只作为独立静态站。
- 补齐 AGENTS、PROTOCOL、HANDOFF、项目边界和测试/部署手册，建立阶段 0～5 路线、证据等级、安全规则与每轮交接纪律。

## 2026-11-29 — 初始化客户端直连实验仓库

- 新建独立实验仓库，与现有 beixiaoguo-CF 生产线路分离。
- 原生 Android/openhongguo 实现为匿名设备状态本地存储、Go/WASM 适配和 CENC Range 解密提供参考。
- 增加阶段 0 页面：用户手动探测两个只读 API 路径，手动粘贴媒体 URL 测试 1 KiB Range。
- 不自动注册/重置匿名设备，不记录完整播放 URL，不下载整集视频。
- CI #1 测试成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46271167897。该测试不代表真实上游 CORS 成功。
