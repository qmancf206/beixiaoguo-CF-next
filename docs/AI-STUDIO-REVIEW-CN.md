# 贝小果 Next：交给 Google AI Studio 的 A/B 播放路线技术评审资料

> 本文可直接复制到 Google AI Studio/Gemini，或作为上下文附件。请按 Chromium/Chrome 媒体栈与通用 Web 标准做独立工程评审；不要假设任何浏览器/设备能力。需要时引用 Chromium、Firefox、W3C、ISO-BMFF/MP4 或相关 API 的规范/源码，并区分已证实事实与推测。

## 当前结论更新（2026-12-01；后续事实优先于下方历史基线）

- 上一版本 v0.1.44 的 Next main SHA 为 017830dc3603ad2e76b98ed845de53fcd189198b，CI #138 成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46585365218。
- 用户提供的 Edge 158 media-internals 显示音视频轨 encryption scheme=Unencrypted、audio/video decrypting demuxer stream 均为 false，音频解码器为 FFmpegAudioDecoder。这是当前普通 <video src> MP4 CENC 播放链路未进入解密管线的强证据。
- 研发优先级改为先验证路线 B：浏览器直连 Range → 现有 Go/WASM CENC → 有界 mdat 窗口 → MSE codec capability。v0.1.45 的范围是预检，不包含 fMP4 重封装或真实 MSE 播放。
- 不把 encrypted=0 当作解密成功证据；它表示到达当前解码器的 buffer 没有 DecryptConfig。ClearKey 状态 usable 也不证明媒体样本已经实际解密。
- 项目仍未完成逐样本明文正确性或 MSE 播放验收。生产参考仓库只读，默认兼容模式不变。
- openhongguo 正式 `v1.0.0` Release/tag 已核实存在，tag 指向 `3d2131120b310b66805ff0d7b19a9b922b3ca5c7`。构建默认固定到 `v1.0.0`；必要时仍可显式设置 `BXG_OPENHONGGUO_REF`。

下文第 1 节中的 v0.1.36 版本/提交和浏览器结果是历史评审基线，不代表当前 main。
## 1. 项目简介与目标

仓库：https://github.com/xiaobei206/beixiaoguo-CF-next

贝小果 Next 是匿名浏览器客户端实验线，保留贝小果的发现/搜索、短剧详情与分集、播放设置、收藏/观看历史和 DEBUG；重点比较受保护 CENC 视频在浏览器直连时的可行性。它不是生产版替代物，也不是单纯的 CORS 检测页。生产参考仓库 xiaobei206/beixiaoguo-CF 保持只读；当前只在独立 HTTPS 测试站测试，不改变生产域名、Pages、Worker routes 或用户流量。

当前版本 v0.1.36；本轮起点 main SHA：
40d198fbe58c0e828904b35a7fb78b337a7442be

当前 main 起点的 GitHub CI Run #72 已成功：
https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46416511900

请注意：CI 通过只证明受自动化覆盖的构建/测试契约，不证明真实上游、CENC 解密、原生播放器或真实设备播放成功。

## 2. 当前架构与项目边界

- 默认兼容播放：同站 CF API/Pages Functions 处理匿名 API 与播放模型；受保护媒体经 CF Range 会话，CF 侧现有 CENC/WASM 逻辑解析 progressive MP4 并执行 AES-CTR 解密。此模式是现有基线，A 失败不改变默认值。
- 混合模式路线 A：API 和播放模型仍由 CF 处理；上游视频 URL 与本次 ClearKey 交给当前页面；原生 HTMLVideoElement 直接向上游 CDN 请求媒体/Range，并通过 EME ClearKey 处理 CENC。视频正文不经 CF 代理。这是为了避免自己重造媒体传输与播放器管线，当前已实现代码与诊断，但未证明成功播放。
- 路线 B：浏览器 Fetch 直接向上游读取加密媒体 Range，由浏览器中的自有 CENC WASM 解析 MP4 layout 并执行 AES-CTR 解密，再把正确结构的明文媒体交给原生解码器。视频正文不经 CF，且不依赖 EME。完整的 Range → 解密 → 原生播放器交付、seek、取消请求、分段调度和缓冲生命周期尚未完成。
- /direct.html 全直连实验是第三种独立实验：浏览器中运行 openhongguo Go/WASM SDK，直接读取匿名 API，再尝试原生 EME；它不是路线 B。

仓库中可评估复用的 CENC 代码包括 edge-cenc/cenc/layout.go 及 Go 测试。它实现 progressive MP4 中的样本布局/加密区间处理和 AES-CTR Range 解密相关逻辑；但服务端 Fetch 回调、WASM 构建目标和浏览器播放器交付仍需逐项核验。不能把已有 CENC WASM 初始化/ping 说成 B 已经能播放。

## 3. A/B 路线比较

| 维度 | A：原生 Range + EME ClearKey | B：浏览器 Range + 自有 CENC WASM |
|---|---|---|
| 上游密文由谁读取 | 原生 HTMLVideoElement/浏览器媒体栈 | 浏览器 JS Fetch |
| 谁解密 | 浏览器 EME ClearKey/CDM 路径 | 网页中的自有 WASM/CENC 实现 |
| 是否依赖 EME ClearKey | 是 | 否 |
| 正文是否经 CF | 否 | 否 |
| 播放器交付复杂度 | 低，依赖原生播放器 | 高，需要 MSE/合适的媒体段交付方案 |
| 拖动/Range/取消 | 大多交给原生媒体管线 | 应用自己设计与测试 |
| 跨域限制 | 原生媒体请求/CORS/referrer/上游策略需要验证 | Fetch 必须让 JS 可读响应正文和 Range，CORS 仍是前提 |
| codec/OS 解码约束 | 仍然存在 | 仍然存在 |
| 最大风险 | EME 配置/平台能力/codec 的交集 | MP4/CENC 正确性和明文媒体交付/生命周期 |

B 不是“把 WASM 塞进网页就结束”。原生 <video> 不能直接把任意 Fetch ReadableStream 当作 src。需要评估 MSE 是否适合源文件的 progressive MP4 结构、是否需把相关媒体组织成合法初始化段和媒体段、如何处理 moov、sample offsets、IV/subsample encryption、seek、取消和缓存。不要预设任意 Range 数据可以直接 append 到 SourceBuffer，也不要用整集 Blob 冒充 Range 设计。

## 4. 最新真实浏览器结果（用户于 2026-11-30 提供）

测试站：https://beixiaoguo-cf-next-test.pages.dev/
当前日志版本：0.1.36
上游播放模型标签：bytevc1
候选 codec 来自 capabilityBasis=mapped-alias：
- 视频：video/mp4; codecs="hvc1.1.6.L93.B0" 和 video/mp4; codecs="hev1.1.6.L93.B0"
- 音频：audio/mp4; codecs="mp4a.40.2"

这些 HEVC profile/level 尚未用完整源文件 hvcC 确认，是从 bytevc1 别名映射出的候选，不要假定一定正确。

### Firefox 161 / Windows UA（日志时间 2026-11-30T12:50:10Z）

- Discover/API、设备注册和播放模型请求成功；播放端获得 source/key。
- 对 hvc1/hev1，video.canPlayType() 返回 probably；对 AAC 也返回 probably。
- 对 hvc1/hev1，MediaSource.isTypeSupported() 返回 true；AAC 也为 true。
- 但 episode 3、4 的 navigator.requestMediaKeySystemAccess("org.w3.clearkey", [configuration]) 均在 requestMediaKeySystemAccess 阶段返回 NotSupportedError。所以该尝试未运行 createMediaKeys/setMediaKeys，也没有进入后续媒体打开阶段。
- 这只证明该次 EME 配置协商失败；不能单凭此错误断定 Firefox 没有 EME，也不能只凭 canPlayType/MSE 支持推断 ClearKey/HEVC 加密组合会被接受。

### Edge 158 / Windows UA（日志时间 2026-11-30T12:48:58Z）

- hvc1/hev1 与 AAC 候选的 canPlayType 为 probably，MSE 类型支持为 true。
- 部分 episode 4、5 尝试在 EME access、createMediaKeys、setMediaKeys 和媒体源赋值阶段成功。
- 用户提供的日志窗口随后显示 player.media.waiting：currentTime 0、duration null、bufferedEnd 0、readyState 0。日志截取中尚未看到能证明成功打开/播放的 loadedmetadata / playing，但采集窗口可能不足，所以应表述成“尚未证实成功”，不要宣称永久失败。
- Edge 的后续核心问题是：原生 video 实际发出了什么 Range 请求、得到什么 HTTP/重定向结果，是否出现 encrypted、loadedmetadata 或明确的媒体 error。

### 已知 MP4 采样限制

先前单次最多 64 KiB 的 Range Fetch probe 可读到 HTTP 206、video/mp4，样本见 ftyp、hvc1、encv、sinf、schm、tenc 等标记。多个样本的 moov 声明大小约 175–271 KiB，超过 probe 上限，完整 hvcC 未获知。Fetch probe 206 不证明原生 video 自己成功读取；CENC box 标记也不证明已解密或已解码。

## 5. 请重点评审的问题

请按以下主题给出技术判断和最小验证实验，不要只给泛泛的“检查 CORS/更新浏览器”。

### A. Firefox 的 EME NotSupportedError

1. 在 canPlayType=probably、MediaSource.isTypeSupported=true、但 requestMediaKeySystemAccess("org.w3.clearkey", ...) 立即拒绝的条件下，可能的根因分类有哪些？这些 API 分别在承诺什么、不承诺什么？
2. 建议怎样拆分配置，最小区分：ClearKey/key system 不可用、audio-only 失败、video-only HEVC 失败、codec candidate/profile 不真实、initDataTypes=["cenc"] 或 sessionTypes=["temporary"] 组合问题？哪些是有价值的独立 probe，哪些会有误导？
3. Firefox/Chromium 是否建议以 MediaCapabilities.decodingInfo、requestMediaKeySystemAccess 的逐候选矩阵或其他 API 作为能力探测？请说明边界，并提供可引用的官方资料/源代码依据。

### B. Edge EME 初始化后仍没有打开媒体

1. 优先看哪些 Network / Media / EME 证据：原生 video Range 请求、206/403/其他状态、redirect、CORS、encrypted、loadedmetadata、readyState/networkState、媒体 code 4？
2. 如何把“上游拒绝/原生请求没有正确发出”“MP4 parser/初始元数据问题”“真实 codec profile/level 不支持”“CENC/EME 初始化问题”分成可证伪的分支？
3. 当前 64 KiB moov 采样明显小于其声明 size，建议如何安全获取完整初始化元数据并解析实际 hvcC/RFC 6381 codec string，而不下载整集/在日志泄露签名 URL 或 key？

### C. B 路线：浏览器 Fetch Range + 本地 CENC WASM

1. 对当前 progressive MP4 / CENC AES-CTR 结构，怎样把浏览器 Fetch 直读上游的 Range 结果、WASM 的 sample layout/decrypt 与原生解码器组合起来？建议最小可行交付方案。
2. 应优先使用 MSE/SourceBuffer 并生成合法的初始化/媒体段，还是设计其他本地交付方法？请比较浏览器兼容性、实现量、内存、seek、buffer、取消/切集行为。不能直接假设把任意 Range 的明文 bytes append 到 SourceBuffer 就合法。
3. 现有 edge-cenc/cenc/layout.go 中的等长 MP4 box 转换、sample offsets、IV 和 subsample 处理逻辑有什么潜在边界，应如何验证它可安全移植至 browser WASM？
4. 请给出最小的分阶段 PoC：先证明 direct Fetch Range → WASM 解密输出正确，再证明 loadedmetadata/实际帧，再逐渐加入 seek、连续播放和切集。每阶段需要什么证据和回归测试？

### D. 路线优先级

在已经有默认 CF/WASM 兼容模式、A 能运行但 Firefox EME 配置拒绝、Edge EME 部分初始化后没有证明 media-opened 的情况下，你建议：
- 再给 A 做一次有限的、信息增益最高的诊断；
- 还是开始 B 的小型可回滚原型；
- 或者 A/B 并行但严格限定工作量？

请给出推荐顺序、停止条件和主要风险。请区分“技术上可行”“仓库已有部分实现”“真实浏览器已经通过验收”三种结论。

## 6. 回复格式要求

请按以下结构回答：

1. 你认为当前根因的优先级排序（每条标注证据/假设）。
2. 对 A 的最小诊断矩阵，列出每种配置的目的、预期结果如何解读。
3. 对 B 推荐的具体浏览器媒体交付架构和最小 PoC 步骤。
4. 建议的 A/B 投入优先级与明确停止条件。
5. 官方规范/浏览器源码的出处链接；不要用未经验证的传闻代替支持矩阵。
6. 明确写出你仍缺少哪些证据，以及哪些结论不能从当前日志推导出来。

不要建议把视频整集下载进 Blob、把媒体正文经 CF 代理（这会违背路线目标）、使用 mode:no-cors、绕开浏览器安全检查，或记录/上传完整签名媒体 URL、Cookie、设备 token、ClearKey 或视频正文。