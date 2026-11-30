# 贝小果 Next 当前交接状态

## 当前阶段：v0.1.37 — 路线 A 的有界媒体元数据与 EME 诊断

### 真机前精审修复（v0.1.37，2026-11-30）
- 主站 DEBUG 结构化保存现已补齐：限深/限量保留数组与嵌套对象，允许 PSSH System ID 与 EME key status 进入导出包，同时按敏感字段名屏蔽 ClearKey、KID、sign/signature 等。
- 追加接线：主站 public/assets/app.js 现在接收并写入 EME message、key status、license-updated、waitingforkey、重复 initData 与矩阵异常事件；记录主站最终 video.play() resolve/reject。此前 clear-key.js 已发出但主站未转发的事件现在可进入导出 DEBUG。
- 修正 tenc 的固定字段边界、default_isProtected、IV 大小及 constant-IV-size 偏移，并把测试夹具改为规范布局；增加多字节 HEVC constraint flags 的 codec string 回归用例。
- 将七组 EME 能力矩阵改为后台诊断，不再阻塞实际播放配置；元数据 Range 探测总超时收紧至 2.5 秒。video.play() 采用非阻塞观察，清理函数不等待播放 Promise；增加 keystatuseschange、message、license-updated、waitingforkey、重复 initData 去重。
- API DEBUG 对敏感键（包括 clearKeyHex、keyHex、KID、sign/signature）统一脱敏，并保留受限长度的安全数组/嵌套字段，避免 PSSH/状态数组被静默丢弃。
- 上述为源码与自动化回归修复；不代表真实浏览器已成功解密出画。须核验本次代码提交的最新 CI 后，再部署独立测试站；不改生产仓库或正式流量。

### 本轮代码与证据边界
- 新增 `assets/cenc-probe.js`（发布副本为 `public/assets/cenc-probe.js`）：以 CORS Range 定位顶层 Box、读取完整 moov（硬上限 2 MiB），解析 hvcC/RFC 6381、frma、schm、tenc、moov 中的 pssh 及常见 AAC esds 摘要。只保留脱敏标量，不输出媒体 URL、Key、KID 或正文。
- Route A 启动前逐项运行 EME A1–A7；如果读到了有效 hvcC，实际播放配置改用真实视频 codec，否则保留之前的候选配置。元数据 Range 失败会记录失败类别并继续旧播放尝试，不把诊断失败当成播放失败。
- 原生 video 在 18 秒仍没有 loadedmetadata 时记录一次状态快照。测试夹具已增加到 `tests/cenc-probe.test.mjs`；静态检查确认开发模块与 public 发布副本一致。
- **尚未验收真实 CENC 出画、连续播放和 seek；路线 B 的 fMP4/MSE 交付仍未实现；本轮没有部署 Pages，也没有修改生产仓库或正式环境。** 诊断与 Stage 0 代码的已验证提交为 `0c335e2ea7fcba302155f1605ac0c1321c795565`（https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46436975205）；后续文档提交不改变代码。

### 下一步
1. 核验最新 CI 的 Windows npm test 与 Linux Pages/Workers 构建和 smoke，修复失败后再看最终结论。
2. 部署到独立测试站，Firefox 161 / Edge 158 各播放一集，复制 DEBUG；对照 `metadata-probe`、A1–A7、`encrypted`、`media-open-timeout` 和浏览器 Network 的原生 video 请求。
3. 若 Edge 仍为 `readyState=0`，再获取 `edge://media-internals`。不根据单个前端快照直接下结论；路线 B 仍按 Stage 0 解密等价和 Stage 1 首帧分段 MSE 原型推进。

## 历史阶段：v0.1.36 — A/B 路线评审与真实浏览器证据校准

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
