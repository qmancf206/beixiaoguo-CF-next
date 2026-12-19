### 2026-12-19 · v0.1.69 播放状态、Route B 与 CENC 边界收口

- 主站新增本地断点进度/集数恢复入口、30 集分页、默认画质/倍速持久化与自动连播开关。进度不上传服务端。
- Route B 预热无法继续缓存时不再无限重复同一区间；Range、WASM ready、CENC layout open 支持外部取消。预期取消单独记为 debug 事件，保留“Route B 失败不静默切回 CF 兼容模式”的边界。
- CENC native/WASM 校验包含畸形 IV、saiz/senc 辅助数据计数、stsc 单调性、sample/subsample 范围与 JS 数值精度；fMP4 HEVC 归一化不原地修改共享源 moov。
- 主页 Toast 在 dialog Top Layer 可见；DEBUG 导出统一报告头并可切换精简/详尽。网页电视接力校验 message origin，关闭弹窗时取消待处理回执，发送失败会尝试恢复本机播放。
- 版本 VERSION/package.json/API/HTML/JS 资源键同步为 0.1.69；assets 修改后需运行 node scripts/build-direct-client.mjs，并保证 direct-client 静态镜像逐字节一致。
- 本版必须由 GitHub Actions 的 Linux/Windows npm test、Pages Functions runtime smoke、Workers dry-run/runtime smoke 和 CENC WASM 等价性门禁验收。CI 通过不等于已在真实浏览器/电视上确认画面、声音、seek 或跨设备接力；不部署生产 Pages/Workers，不修改 beixiaoguo-CF。

---

### 2026-12-18 · v0.1.68 网页直连接力修复（不再要求 N1）

- 纠正上一个候选版本仅补字段却固定返回 `LOCAL_NETWORK_REQUIRED` 的问题。主网页改为填写电视局域网 IP/端口/编号，先做无副作用 `device_info_ack` 查询，再直发播放表单并校验真实 `play_ack`。
- 电视自主解析剧集并播放；不传视频流/媒体直链/解密密钥，不把 N1 设为 CF 接力强制中转。Cloudflare API 不充当控制或媒体代理。
- 更新主页、全直连页和静态资源的统一版本/缓存键与静态门禁。
- CI 和真实浏览器到电视的同 Wi-Fi 联调必须分别记录；当前不声称已部署生产 Pages/Workers，也不声称已完成实机验收。

---

### 2026-12-18 · v0.1.67 通用接力协议 v1 字段对齐

- 主站 API 设备列表返回协议 v1 能力元数据并明确 `localNetworkDiscovery:false` / `directTcp:false` / `localBridgeRequired:true`；播放接力在公共 Worker 中继续返回 `LOCAL_NETWORK_REQUIRED`。
- 主站浏览器负载加入 `series_title` 与发送方名称/设备 ID/设备类型/平台字段，并优先显示真实回执消息。此字段契约为未来通过 N1/本地助手互通做准备，当前没有伪造远程 TV 发现。
- 全直连资源 `assets/app.js` 与 `public/assets/direct-app.js`、运行时/Route B/CENC 源码和镜像一并升版本；主站、全直连页、API 和包版本统一到 0.1.67。
- 待 npm test、Pages/Workers smoke 与真实设备验证确认后才能标记完成；本次提交不会自动部署生产 CF。

---

### 2026-12-11 · v0.1.63 Route B 默认与 DEBUG opt-in

- 主页受保护 CENC 视频默认选 Route B，兼容模式作为手动备选；通过迁移标记将旧版 edge 默认值迁到 Route B 一次，保留其他缓存/预取数值。
- DEBUG 总开关位于播放设置，默认关闭；关闭时主页面/播放器 DEBUG 按钮隐藏、前端 debugWrite 与 X-BXG-Debug header 停用，服务端请求 trace 与会话日志也不记录。重新开启后才加载本地历史并恢复诊断收集。
- 版本更新到 v0.1.63；必须验证 Linux/Windows npm test、Pages/Workers smoke、默认值迁移以及 DEBUG header/logging 门禁。不发布 Release，不部署生产 CF。

---
### 2026-12-10 · v0.1.62 GOP PTS 边界与缓存命中修复

- 根因进一步收敛为 GOP end 使用下一 GOP 同步样本 PTS：正 composition offset 的 HEVC IDR 会使当前 GOP 结束时间虚高；`gopPresentationWindow` 现只基于 GOP 自有样本计算 min PTS 与 max(PTS+duration)，并同时用于 `BuildFMP4GopSegments` 与元数据 GOP 时间表。
- Route B 的 `isGopBuffered` 使用更合理的两端边距；追加记录绑定 generation，旧 seek/recovery generation 可重试，同 generation 的缺口仍 fail-fast。追加日志附带 `videoBuffered` / `audioBuffered` 区间。
- Range cache 命中不再把每次 `.slice()` 副本保留在 `touchedBuffers` 直到会话结束；新增 Go/Node 回归与静态门禁。版本更新到 v0.1.62。
- 完整 CI 通过前不合并；合并后须在测试站重播原分集到 12 秒附近，确认 GOP 顺序继续推进并检查画面、声音、缓冲恢复和 seek。不发布 Release、不部署生产 CF。

---
### 2026-12-10 · v0.1.61 Route B 真实播放日志修复

- 真实浏览器日志显示同一个 GOP 在约 2.8 秒内产生 162 条 append 事件，但媒体缓冲末端未覆盖播放头；根因是播放头位于缓冲区外时 scheduler 重选同一 GOP，并在 pump/onTick 中清掉既有 append 记录。
- 去掉 pump 与 timeupdate/waiting 恢复路径上的无条件清除；同一 GOP 已追加但双轨 ranges 仍不覆盖时，发出 `mse-gop-buffer-no-progress`，停止循环并记录 MediaElement、视频 SourceBuffer、音频 SourceBuffer 的 ranges。
- 增加回归单测与静态门禁，版本/资源键更新到 v0.1.61。CI 仍需通过；此修复只阻断重复追加并提供诊断，未宣称真实画面和声音已通过验收。

---

### 2026-12-10 · v0.1.60 Route B 连续播放审计修复

- Route B 从实际连续缓冲末端推导下一个 GOP，按完整缓冲区间判断已追加内容；回拖时补中间缺口，首帧有正 composition timestamp 时对齐公共缓冲起点。
- fMP4 track 索引按 Layout 缓存，音频样本切窗计入 elst.media_time，支持片尾静音；Init Segment 清除 mvhd/tkhd/mdhd 的满时长。WASM fMP4 二进制接口返回 Uint8Array，避免 Base64 中间副本。
- Route B CENC Range fetchers 按 layoutId 路由；lease 使用真实媒体过期时间、前台 touch 与失效 layout 重开。连续播放跳过重复的独立 metadata/moov 探测。
- 受保护媒体预热进入 waitUntil 并串行执行；静态模块导入补版本参数，/ 与 /direct.html 设置 no-cache。主播放器切集监听器、设置恢复、全屏对话框和临时 2× 指示已修复。
- 目前 CI/运行时 smoke 只能证明代码与模拟运行路径；真实浏览器在目标设备上的画面、声音、长暂停恢复和跨 GOP seek 仍需实际播放验收。

---

### 2026-12-08 · v0.1.58 Route B DEBUG 入口修复

- 修复两个 Route B DEBUG 按钮对播放器内部 `activeRouteBContext.protected` 的硬依赖。现在按当前播放/选中分集发起独立 `mediaMode=eme-direct` no-store 凭据请求；是否为受支持 CENC 由 API 返回决定。
- 按钮点击立即写入独立 DEBUG 事件；无当前分集、未受保护、凭据缺失、动态模块加载失败与 MSE 失败均有具体可见提示；错误信息先脱敏 URL 与 128-bit key，再写入日志。
- Route B 设置仍 disabled，避免把单 GOP 实验误开放为正式播放路线。当前还没有连续 GOP 调度、seek/缓冲恢复或真实设备声音验收。
- 修复基于 `b21c891f2244f4415f271d75fd349fb6dbbd7cb6`；本修复版本 `0.1.58` 的 CI/Release 结果以新 workflow 运行状态为准。生产 `beixiaoguo-CF` 保持只读，没有执行生产部署。

---
### 2026-12-08 · v0.1.57 发布候选（Route B 首个 GOP 原型）

- 代码基线 `3d301ca795b5f709051d8c8a52dcc029444a5584` 已通过 [CI Run #48072777699](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48072777699)：Linux/Windows npm test、Go native FMP4 tests、CENC WASM、Pages Functions/WASM 与 Workers runtime smoke 全部通过。
- 双轨 fMP4 Go packager 与 WASM 接口已接线；主页 DEBUG 的“路线 B · 首个 GOP 播放验证”尝试各自 Init/Media Segment append，记录 loadedmetadata/loadeddata/playing。真实浏览器画面和声音仍须设备人工验证。
- `v0.1.56` 首轮发布失败后完成 codec 修复；`v0.1.57` 已于 2026-12-08 发布为实验 prerelease，CI Run #48073771487 成功。该发布没有自动部署到 Cloudflare Pages/Workers。
- Route B 仍为设置 disabled；只允许 DEBUG 显式试验单 GOP，不宣称连续播放、seek、声音、Safari/移动端已通过。Route A 不在主页选项；全直连留独立页；生产 CF 只读。

---

### 2026-12-08 · v0.1.56 Route B B1 首个 GOP 原型

- `edge-cenc/cenc/fmp4.go` 新增 progressive MP4 双轨解析、HEVC 内存 Level 归一化、清流 Init Segment 和 GOP `moof+mdat` 生成。加密 sample entry 通过 `sinf/frma` 映射回 hvc1/mp4a，并从 init 移除 CENC protection/auxiliary boxes。
- CENC WASM 暴露 `fmp4Info` / `buildInitSegments` / `buildGopSegments`，使用现有 Range callback 和 CENC Layout 解密取回样本。新增合成 MP4 tests 覆盖双轨 init、signed trun CTO、sync sample flags、AAC elst=2048、roll group 和清流化。
- 主页面 DEBUG 增加“路线 B · 首个 GOP 播放验证”：双 SourceBuffer append video/audio init 与 GOP0，记录 loadedmetadata / loadeddata / playing。该功能只是诊断原型，设置里的 Route B 仍禁用，不宣称完整播放器/音频已验收。
- Route A 从主选项移除；full-direct 页面/源码保留孤立；默认兼容模式不变。真实浏览器测试、人工声音确认和下一轮 CI 待验证；没有独立测试站/生产部署。

---

### 2026-12-08 · v0.1.55 选线测试同步

- 首轮 CI 指出 `tests/browser-client.test.mjs` 仍要求主页必须显示 Route A 与 full-direct 入口，与 v0.1.55 选线要求冲突。已将两项回归测试改成验证：Route B 仅显示为 disabled、主页不暴露 A/full-direct 主选项、独立 `/direct.html` 仍存在。
- 此项修正只更新测试期望，不删除原生 EME API/源码，也不把 Route B 标记为已可播放。等待后续完整 CI/Release 结果。

---

### 2026-12-08 · v0.1.55 选线收敛与 Route B 预检脱离路线 A

- 主页设置移除 Route A 的 EME-direct 可选项，显示禁用的 Route B 项直至 B1 真实播放验收；旧 localStorage 的 `eme-direct` 自动迁回 `edge`。
- 主页 DEBUG 移除 full-direct 连接等级 selector/跳转；`/direct.html` 和全直连源码仍独立保留作回滚/取证，不再暴露为主页主流程选项。
- Route B 预检可从兼容模式当前受保护分集启动。用户显式点击时，前端调用 no-store playback API 临时取上游 HTTPS URL 与 ClearKey，校验后只保存在当前内存；日志不含 URL/key，预检不接管播放器。
- 版本 0.1.55，资源 cache query 同步。Route B 设置项明确 disabled，因为 fMP4/MSE B1 和真实出画有声尚未实现/验收。无生产或独立测试站部署。
- 下一步第一动作：开始 Go/WASM 双轨 Init Segment / GOP Media Segment 输出，首 GOP 真实浏览器验收后才开放 Route B 设置。

---

### 2026-12-08 · v0.1.54 最终验证完成（以代码 SHA `ae9998c` 为准）

- GitHub Actions CI Run [#48061859545](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48061859545) 已成功：Linux `npm test`、SDK/WASM smoke、Pages Functions bundle/runtime smoke、Workers dry-run/runtime smoke，Windows `npm test` 全部通过。
- Experimental Release Run [#48061859341](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48061859341) 已成功；`v0.1.54` prerelease 已发布：[Release 页面](https://github.com/xiaobei206/beixiaoguo-CF-next/releases/tag/v0.1.54)，包含 `beixiaoguo-cf-next-v0.1.54-build-info.txt`。
- 验证的代码提交：`ae9998ca5ee89419f40a726a0ada4ca9e0cf9462`。CI/Release 只验证自动化构建与模拟运行时；尚未部署独立 HTTPS 测试站、未做真实浏览器 Route B fMP4 append/出画有声/seek 验收，生产 `beixiaoguo-CF` 保持只读。
- 本轮经历两次静态门禁修正：一次修正 DEBUG 换行断言的反斜杠层级；一次重命名新增 CENC runtime source 变量，避免与既有构建检查变量重复声明。第三轮完整 CI/Release 全部通过，前两轮失败记录保留，不记作成功。

---

### 2026-12-08 · v0.1.54 静态检查变量名冲突修正

- 第二轮 Actions 日志确认 `scripts/check-static.mjs` 中新旧两个 CENC runtime 源码变量同名，Node 在载入静态检查脚本时触发重复声明。
- 已将新增门禁变量改为 `cencRuntimeLifecycleSource`，保留原有 `cencRuntime` 构建产物检查及 Go 生命周期 import 检查；DEBUG 双反斜杠断言也保持严格。
- 新一轮完整 CI / prerelease 结果待本次 follow-up commit 验证。

### 2026-12-08 · v0.1.54 CI 静态门禁转义修正

- 首轮 Linux CI 的 Static checks step 失败；核对后发现新增 DEBUG 换行断言字符串转义多匹配了正常的单反斜杠形式。
- 已修正为仅检测错误的双反斜杠 `\\n`，保留主应用源码中的正确 `\n` 换行，并保持质量缓存断言不变。
- 后续 CI / prerelease 将以此修正提交为准；首次失败的 Run 不记作通过。
### 2026-12-08 · v0.1.54 P0 修复与 Route B B1 设计冻结

- 起点 main：`604ee2ff32acb658bd2203842c797a58748a8a2e`。变更目标仅为 Next 实验仓库 `xiaobei206/beixiaoguo-CF-next`。
- 服务端 functions/cenc-runtime.js 与浏览器 assets/route-b.js 共用 Go WASM 退出观察器，覆盖 go.run() 异常退出及意外正常返回；generation、Promise identity 和 ready callback identity 防止迟到的旧实例清理新实例。
- Route B 的 cenc-probe、wasm_exec、cenc-range.wasm cache query 更新到 v0.1.54；主站预取缓存按 episode + requestedQuality 匹配，旧画质不再复用。
- 修复主站 DEBUG 文本换行与 rejection stack split；Direct 构建新增 cenc-probe 和 runtime lifecycle helper 复制。
- 根 go.mod require/replace 对齐 openhongguo v1.0.8（commit `1868fed07a6cbeb72fbef76d0730d89d7476ecde`）；独立 build-openhongguo-wasm.mjs 保留为显式构建入口。
- B1：双 SourceBuffer；Go/WASM 生成双轨 Init/Media Segments；trun version 1 signed composition offsets；分别处理 sample_flags / first_sample_flags；保留源 elst 和 roll group；HEVC DPB-aware Level 同步修正 hvcC 与 VPS/SPS；Range 合并遵守预算。
- 新增 Go runtime observer resolve/reject 回归测试。最终代码提交 `ae9998ca5ee89419f40a726a0ada4ca9e0cf9462` 的 [CI Run #48061859545](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48061859545) 成功（Linux/Windows npm test、Pages/Workers 构建与 runtime smoke 全通过）。
- [Experimental Release Run #48061859341](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/48061859341) 成功，`v0.1.54` prerelease 已发布：[Release](https://github.com/xiaobei206/beixiaoguo-CF-next/releases/tag/v0.1.54)，build-info 资产已上传。
- CI 与 Release 没有部署独立测试站/生产环境；真实浏览器 CENC、Route B fMP4 append、出画有声、seek 和连续播放仍未验收。生产 CF 保持只读。
- 下一步第一动作：确认 Linux/Windows npm test、Pages Functions/WASM smoke、Workers dry-run/runtime smoke 全绿，再开始 Route B B1 双轨 ISO-BMFF 重封装。

---

### 2026-12-08 · v0.1.53 / openhongguo v1.0.8 发布候选（实验 prerelease）

- 混合 Go/WASM 与浏览器 Full Direct SDK 构建固定到自有正式 `openhongguo v1.0.8`，tag commit `1868fed07a6cbeb72fbef76d0730d89d7476ecde`；构建脚本和静态门禁均要求 `internal/media/hevc.go` 中存在 `hvccRequiredDPB`。
- 版本目标 `0.1.53`：VERSION、package、API、主应用 APP_VERSION、Full Direct DIRECT_APP_VERSION、主页面/直连页面与 cache key 同步。
- Next 的共享匿名身份策略保持 `deviceResets=0`；SDK 独立 MiniReel 播放身份仍由 SDK 自己按路由规则管理，不写入共享 ProfileStore/IndexedDB。
- 本仓库仍是实验线，Release 应保持 prerelease。CI 与 GitHub prerelease 不部署生产 CF，也不自动部署独立 HTTPS 测试站；真实浏览器、EME/CENC、HEVC、fMP4/MSE、seek 和连续播放仍未验收。
- 提交 SHA、CI/Release URL、资产核对和剩余验收将在工作流完成后回填。生产参考仓库 `xiaobei206/beixiaoguo-CF` 只读。

---

# 贝小果 Next 当前交接状态

### 2026-12-04 · v0.1.52 / openhongguo v1.0.7（代码 CI 已通过；实验 Release 由本次 CHANGELOG 更新触发）

- Go/WASM 和浏览器直连桥接均固定使用自有 SDK v1.0.7，源码 commit `d4080728a1ee077ac776314e3a33b9d9b39b1146`；构建期运行 SDK Go tests，并由静态源码门禁检查独立 MiniReel 播放身份、两小时缓存及路由刷新实现。
- 应用 VERSION、package、API、主页面 APP_VERSION、全直连 DIRECT_APP_VERSION、两个 HTML 页面和 CENC 模块缓存参数统一到 0.1.52；新增测试约束 canonical / generated direct-app 版本完全一致。
- Next 的共享目录身份策略仍为 `deviceResets=0`，不会调用 ResetDevice 去自动重置/更换片库身份。SDK v1.0.7 的 MiniReel 播放身份是独立的、内存态的播放身份；仅其自身遇到空响应或播放业务码 110001 时按 SDK 规则刷新，不写入共享 ProfileStore/IndexedDB，不影响收藏、历史与播放进度。
- CI Run [#47369191263](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/47369191263) 已通过 Linux Go SDK/Node、Pages Functions/WASM、Workers dry-run/runtime smoke 与 Windows npm test。首轮 Pages smoke 的 health 字段透传问题已修正。
- 本仓库是实验线。GitHub Release/CI 不会部署独立测试站或生产 Cloudflare CF；真实浏览器详情、分集、播放、EME/CENC 仍需单独验收。

# 贝小果 Next 当前交接状态

### 2026-12-04 · v0.1.51 / openhongguo v1.0.6

- Go/WASM 与浏览器直连桥接均固定使用自有 SDK v1.0.6，提交 `f64f149b4a8dbd46f74a6879d52d14c3ebf207ba`；同步 `go.mod`、构建脚本、SDK smoke 和 Release build-info。
- 视频详情/排行/弹幕的 V5 签名与元数据映射、VideoTab 优先播放及有界回退随 SDK 更新；Next 两种模式仍维持 `deviceResets=0`，不自动更换匿名身份。
- 本仓库为实验线。GitHub Release 及 CI 不会部署生产 CF 或独立测试站，真实浏览器媒体/CENC/EME 播放仍需单独验收。


## 当前维护状态补充（2026-12-04；v0.1.51 / openhongguo v1.0.6 升级提交，CI/实验站验收待确认）

### 当前用户故障与改动

- 用户反馈：Android/iOS 更换匿名身份后恢复播放，浏览器端 Cloudflare / CF-next / N1 Web 仍未恢复。
- 源码对照已证实原生客户端详情读取采用 `getSeries` + `listEpisodes`；CF-next 原详情 handler 调用 `getSeriesBatch`，SDK 对应另一条 `multi_video_detail/player/v1` 路径。
- 已提交：`8bae85d1a24320dc233190010ae583f34247c8aa`。详情 API 改为 `getSeries` → `listEpisodes`，保留已有 `{series, episodes}` 返回结构；仅分集调用错误码 `ANONYMOUS_LIMITED` 时保留 series 并返回空 episodes，其他错误继续向调用方暴露。
- 新增 Node 测试覆盖原生调用顺序、JSON 形状、ANONYMOUS_LIMITED 容错、其他错误传播、空 series。已接入完整 `npm test`。
- CI 结果已确认：代码提交 8bae85d1a24320dc233190010ae583f34247c8aa 的 Run [#47159190863](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/47159190863) 成功；交接文档提交的 Run [#47159496215](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/47159496215) 成功。两轮均覆盖 npm tests、Pages Functions / Workers smoke。
- **Next 仍是实验仓库**：本次只修改 `xiaobei206/beixiaoguo-CF-next` main；不改生产 CF 仓库、不部署正式域名/Worker/Pages、不切换用户流量。CI 通过也不等于独立测试站部署或真实浏览器播放成功。

### 下一步第一动作

1. 确认 Run #47159190863 完整 npm test、Pages Functions、Workers dry-run/runtime smoke 均通过。
2. 若要验证 Next，先部署独立 HTTPS 测试站；保留默认模式和全直连实验的独立 DEBUG，不对生产环境操作。
3. 用同一作品验证 detail 与 episodes 请求分别走 `video_detail/v1/`，再验证播放。保留 HTTP 状态、响应字节数与 trace；不要将测试站结论外推为生产修复。

## 当前阶段：v0.1.50 — 同步 openhongguo v1.0.5，加入手动匿名身份更换且继续禁用自动轮换

### 本轮问题与策略边界
- 用户的 Android 诊断捕获到播放 HTTP 200 + 业务码 110001（未知异常/位置异常）；共享 openhongguo v1.0.5 已保留 ResolvePlayback 内的有限 110001 自动恢复策略，并增加失败可回滚的手动 ResetDevice。
- Next 的 AGENTS/PROTOCOL 明确禁止页面失败时后台自动换设备/重置档案；混合 API client 与全直连 WASM client 都保持 deviceResets=0。出现 110001 后不自动换身份、不静默重试换设备。
- 当前 Next 是技术实验线；生产参考仓库 xiaobei206/beixiaoguo-CF 只读。不要把实验线 commit、CI 或 release 描述为生产 CF 已更新。

### 本轮变更
- SDK 固定到正式 v1.0.5 tag / commit d8b8fcf706bcf711c43d6b29d4556096ca8f6e28；构建源码门禁检查 110001 识别逻辑、手动 ResetDevice 失败回滚逻辑均存在。
- 混合 API default deviceResets=0；全直连 WASM deviceResets=0。
- 版本目标 0.1.50；主站 DEBUG 新增当前浏览器会话手动换身份 API 和按钮；全直连 `/direct.html` 从 canonical `assets/app.js` 生成按钮，重置当前 IndexedDB profile。自动 deviceResets=0 继续保持。`assets/clear-key.js` 和生成后的 public 镜像将 cenc-probe cache query 对齐 0.1.50。

### 验证和部署边界
- 最终 CI Run #47125701844 已通过 Windows/Linux npm test、Go SDK/CENC、Pages Functions runtime、Workers dry-run/runtime smoke；Release workflow 已由 0.1.50 CHANGELOG 变更触发，待确认正式实验 prerelease 资产。该 Release 不部署 Pages/Workers，真实媒体播放仍待浏览器验收。
- CI 不证明浏览器真实 CORS、媒体 URL、EME、CENC 解密、MSE append、出画/声音或连续播放通过；这些仍须在独立 HTTPS 测试站按路线分开验收。
- 不对生产 CF repo、Pages bindings、Worker route、DNS 或用户流量做任何改动/部署。

### 下一步第一动作
1. 重新执行 Linux/Windows npm test，确认 source/public clear-key 与内部 cenc-probe cache key 均为 0.1.49。
2. 再验 v0.1.49 prerelease Release 和独立测试部署。
3. 对同一失败分集分别测试默认兼容模式、路线 A 与 /direct.html；遇到 110001 时保留日志，等待用户明确操作后才提供显式换身份动作，不自动 reset。

### v0.1.46 本轮运行时修复
- 用户在 v0.1.45 Edge 158 实测中遇到间歇性 502：`Cannot read properties of undefined (reading 'exports')`。这不是上游播放器 API 的业务错误；它表明 Go/WASM 交互时访问不到有效的 Wasm instance exports。当前日志没有 JS stack，尚不能进一步断言底层崩溃触发点。
- 旧代码只在 `Go program has already exited` 字符串时才回收实例；`reading 'exports'` 未进入恢复分支。现在对精确的 undefined/null exports 错误分类为 `wasm-instance-unavailable`，标记旧 Go runtime exited、清理 session clients，并在同一 API 调用内最多重建一次 runtime 后重试。普通上游 HTTP、业务错误不匹配该规则。
- SDK loader 在 `go.run()` 结束/拒绝时同步 `go.exited` 与 `runStatus`；实例初始化时检查 `WebAssembly.instantiate()` 是否返回带 exports 的 Instance。初始化失败会设置可诊断状态并清理旧全局 factory。
- 新增 Worker smoke：模拟 Go runtime 被标记 exited，验证下一请求实际创建新 generation；Node SDK smoke 改为 4 个独立 client 并发触发 JS transport callback。
- 恢复分支仍是针对运行时失效的韧性处理，不证明根因一定是并发，也不把所有 503 归为 Go/WASM。无 trace 的 HTTP 503 仍需独立定位。

### v0.1.45 本轮目标与新浏览器证据
- 用户提供 Edge 158 media-internals：音视频轨均报告 encryption scheme=Unencrypted，audio/video decrypting demuxer stream 均为 false，音频解码器是 FFmpegAudioDecoder。该记录强力支持当前普通 <video src> progressive MP4 路径没有建立 CENC 解密配置的判断。
- 新增主站 DEBUG 的手动“路线 B · Range/WASM 预检”。仅当用户选择路线 A 并打开受保护分集时，前端才在内存持有本次上游媒体 URL 和 ClearKey；点击预检后才进行直连读取。URL 和 key 不写入 DEBUG 或持久化存储。
- 预检仅报告严格限额 Range、MP4 metadata、已有 Go/WASM CENC layout open、有限 mdat 窗口的变化字节数以及 MSE codec capability。窗口字节发生变化并不证明解密正确，也不证明 MSE 播放成功。
- Range 限额：单次不超过 2 MiB，CENC 预检累计响应正文不超过 4 MiB、最多 32 次请求；metadata probe 另有 2 MiB moov 上限；最多试验 4 个 64 KiB mdat 窗口。遇到 CORS/网络不可读只输出可区分到的错误类别，不武断归因。
- 真实 fMP4 初始化段/媒体段构造、逐样本音视频明文验证、SourceBuffer append、实际出画/声音、seek 与连续播放均未完成。默认兼容模式保持不变，Route B 不自动接管播放。
- 当前代码提交、CI、测试站是否部署分别记录；本提交不触发手工 Pages 部署，生产仓库保持只读。
- openhongguo 已正式发布并存在可解析的 `v1.0.0` tag；它指向 commit `3d2131120b310b66805ff0d7b19a9b922b3ca5c7`。Next 构建现在默认固定该 tag；仍可通过 `BXG_OPENHONGGUO_REF` 显式覆盖。固定版本与本次通过 CI 的 SDK main 内容一致，避免后续 main 移动导致构建不可复现。

### v0.1.43 Edge 实测结论（2026-12-01）
- 第 5 集：`audioSampleCount=5982`、`audioFirstSampleSize=185`、`audioMediaTimescale=44100`、`audioSttsFirstSampleDelta=1024`、`audioEditListFirstMediaTime=2048`。第 6 集同样是 185 字节首样本、44100 timescale、1024 delta、2048 edit media_time；错误包同样为 size 185、duration 23220 μs、timestamp -46440 μs。
- 2048/44100 秒 = 46.4399 ms；1024/44100 秒 = 23.21995 ms；因此 edit media_time 对应两个 AAC sample duration，报错 timestamp 正好是其负值，packet duration 也正好等于单个 AAC sample duration。该相关性很强，说明 Chromium 首先失败的正是编辑列表起点前的 AAC priming/preroll 区域；它并不单独证明负 timestamp 非法或就是根因。
- 音轨 `sgpd/sbgp` grouping type 是 `roll`，不是 `seig`。该 group 是 AAC decoder preroll/recovery 描述，不是 CENC KID override。v0.1.43 未解析 roll_distance 和 sample-to-group 映射，所以还不知道此 track 声明了多少 preroll。
- EME 仍是 license updated + key status usable，音视频 default KID match；当前不能把故障归因于“没拿到 key”。但 `usable` 不验证每一个样本的 IV / subsample map 与密文正确性。

### v0.1.44 改动
- 解析 `sgpd('roll')` 的 signed 16-bit roll_distance、`sbgp('roll')` 首个 run、分组覆盖样本数及是否覆盖整条 AAC track。
- 将 edit-list `media_time` 换算成微秒和 AAC sample duration 个数，便于直接与 Chrome 的负时间戳/包 duration 对照。
- 从音轨 `senc` 只读首个样本的 IV 长度、subsample 条目数、clear/encrypted byte 总量；与 `saiz` 首项长度交叉校验，并检查 sub-sample byte 总和是否吻合 `stsz` sample size。不会记录/输出 IV、KID、ClearKey 或媒体正文。
- 新增 roll group 及 senc/saiz 首样本摘要测试，DEBUG 字段上限同步提升到 80，静态门禁检查新诊断能力。诊断扩展不是播放修复。

### v0.1.44 验收 / 下一步
1. 确认 GitHub Actions 全部成功后，测试 Pages 实际显示 0.1.44 再测。
2. Edge 158 播放第 5 集一次，关注 `audioRollDistance`、`audioRollFirstGroupIndex`、`audioRollFirstRunSampleCount`、`audioRollCoversAllSamples`、`audioEditListDelayFrames`、`audioFirstSampleSubsampleCount`、`audioFirstSampleClearBytes`、`audioFirstSampleEncryptedBytes`、`audioFirstSampleAuxMatchesSaiz`、`audioFirstSampleSubsampleRangesFit`。
3. 若 roll distance 与 AAC priming 延迟相符且首样本 CENC auxiliary 结构长度/范围正确，下一步要把未泄露密钥的首个 AAC 样本实际解密结果拿到受控的本地 AAC 解码器验证；不能再只调 EME capabilities。
4. 若 senc/saiz 长度或 subsample 总字节数不吻合，才进一步定位 CENC sample auxiliary data / 上游媒体打包。
5. [最终 GitHub Actions Run #46585078498](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46585078498) 已通过 Windows npm test、Linux 静态/SDK smoke、Pages Functions 与 Workers 构建及 runtime smoke。最终代码 HEAD：`6d306b774d4eaf8fa0376e6b1ff73535de0f5004`。CI 全绿不代表真实 Edge 播放成功；测试站仍需实测。
6. 未经 Edge 实际播放成功，不把 Route A 标为可用或自动回退。

### 参考语义
- Apple QuickTime 文档：AAC encoder delay 由 edit list 与 `roll` sample group 一起表达；典型 AAC `roll_distance=-1`，实际值可依编码器而异。参考 `https://developer.apple.com/documentation/quicktime-file-format/using_track_structures_to_represent_encode_delay_explictly` 与 `https://developer.apple.com/documentation/quicktime-file-format/example_representing_encoder_delay_explicitly`。

### 安全边界
- 只提交至 `xiaobei206/beixiaoguo-CF-next` 开发仓库 main；代码提交不代表 Pages 已部署。
- 不修改生产仓库 `xiaobei206/beixiaoguo-CF`、正式域名、DNS、生产 Pages/Worker routes、Secrets 或生产流量。

---

## v0.1.41 历史记录 — 清音轨 EME 能力声明
- v0.1.41 识别 `mp4a` 未加密轨并在 EME config 中省略该轨道的 protected capability；这仍是有效的通用规则，但此次用户提供的样本是 `enca/cenc`，因此该分支没有触发，也没有改变这些分集的配置。
- [功能代码 CI Run #46558753342](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46558753342) 全绿；真实 Edge 播放未通过验收。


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
