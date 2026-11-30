# 客户端直连可行性验证与结果表

> **历史记录提示（v0.0.6）**：本文件下方记录 v0.0.5 诊断器阶段的探测方法与历史结果，不再描述当前主产品 UI。当前主流程已经接入 openhongguo 匿名 SDK；真实浏览器 CORS、匿名读取和播放证据仍需按当前版本重新采集。

## 1. 目标和边界

本测试只回答浏览器能否在当前 HTTPS 来源读取红果 API 响应和媒体 Range 响应，并查看目标浏览器暴露了哪些媒体/存储 API。它不证明匿名 SDK 协议、CENC 解密或播放链路已经完成。

阶段 0 必须先完成，避免在真实浏览器能力未知时盲目开发完整 SDK、播放器或缓存系统。

## 2. 当前诊断器的功能与限制

### API 探测

- 页面打开时不自动访问上游；必须用户点击。
- 页面探测主 API 和备用播放 API，使用只读 GET 以及故意无效的自定义签名头，观察浏览器 Fetch 能否读取响应。
- 这不是 openhongguo 真实签名请求的完整复刻：真实 SDK 部分路径可能用 POST、gzip 请求体和更多请求头。因此这个探测只能作为低副作用的第一步，不能代替真实 SDK 请求 CORS 结果。
- 即使 Fetch 能读取 4xx，也只表示这次探测响应可读，不表示业务签名成功。
- 页面不访问匿名设备注册路径，不自动注册或重置设备。
- JavaScript 不能读取未通过 CORS 暴露的响应头；实际 Access-Control-Allow-Origin / Allow-Headers 等必须在浏览器 DevTools Network 中检查。

### 媒体 Range 探测

- 本节实测必须使用当前有效的真实媒体 URL；完整地址只在本机输入框临时使用，不得复制到聊天、日志或仓库。
- 开发者手动输入一条当前有效的 HTTPS 媒体 URL，选择 `bytes=0-1023`、`bytes=1024-2047` 或 `bytes=1048576-1049599`（远端 1 MiB 偏移），每次点击只发起一个 1 KiB GET Range 请求。对同一 URL 手动选择三个区间，再更换 URL 并选择下一个样本编号；页面只累计脱敏结果，不自动循环或批量请求。请求条件匹配旧版 CF 媒体代理读取上游时使用的 Accept 值，并通过 Fetch 的 `referrerPolicy: "no-referrer"` 避免发送 Referer；这不能消除浏览器与服务端之间所有差异（例如 Origin、IP、User-Agent 或动态签名时效）。
- 显示请求主机名、最终响应主机名、是否重定向、状态、读取字节数，以及 JavaScript 实际可读的 Content-Range、Content-Length、Accept-Ranges、Content-Type。报告只导出主机名，不导出 URL/query。
- 对 Content-Range / Accept-Ranges 显示“未暴露/无此头”，意味着 JavaScript 无法读取；需要借助 DevTools 确认服务端是否真的没有返回该头。
- 若服务器忽略 Range 并返回 200，前端会在接收响应头后取消响应体，不主动读取整集；所有非 206 响应体均取消，不作为诊断信息读取。对于 206，只有 Content-Range 与所选区间吻合、Content-Length（若暴露）符合 1024 字节、且正文实际读满 1024 字节时才记为精确通过；正文可读但 Content-Range 不可见时标记为“部分验证”。
- HTTP 403 表示该次请求被上游拒绝，但不能单独确定是签名过期、防盗链、请求策略、来源 IP/User-Agent 或其他原因，也不能直接证明不支持 Range。Fetch TypeError 仍可能来自 CORS、DNS、TLS、连接或重定向，不能单独归因为 CORS。

### 浏览器能力探测

- 手动检测当前浏览器公开的 MediaSource、ManagedMediaSource、示例 hvc1/hev1 codec 支持声明、video.canPlayType、MediaCapabilities.decodingInfo、WebCrypto AES-CTR、OPFS 与 Service Worker API。
- HEVC codec string 是一个示例，不一定与真实剧集的 profile/level 一致。能力 API 报告的 supported/smooth/powerEfficient 不能取代真实片源播放验证。
- 检测只读取当前浏览器本地能力，不访问上游。

### 脱敏报告导出

- 导出按钮在用户点击后本地生成文件，不会自动上传。
- 报告仅包含源站 host（不含 URL path/query）、HTTP 状态、耗时、读取字节数、选定响应头、浏览器能力结果、页面 Origin 和 User-Agent。
- 不包含完整媒体 URL、query、响应正文、Cookie、签名、匿名设备档案或内容密钥。
- 报告有明确字段白名单；新增字段时必须同步测试。分享之前仍建议用户检查导出的 JSON。

## 3. 源码中已识别的 API 域名

- 主 API：api5-normal-sinfonlinea.fqnovel.com
- 备用播放 video_tab API：api5-normal-sinfonlineb.fqnovel.com
- 匿名设备注册域名：log5-applog-lq.fqnovel.com

这些域名来源于此前对 xiaobei206/openhongguo 的源码检查；接手 SDK 改造时必须重新核对当前 fork 源码。探测页面刻意不请求注册域名。媒体 CDN 地址由播放模型动态返回，不能假设所有媒体均来自同一个主机。

## 4. 实测步骤

1. 将页面部署到独立 HTTPS 测试站，不能覆盖生产 p.hiu.us.kg，也不要修改 w.hiu.us.kg 的生产 Worker 路由。
2. 在桌面 Chrome 打开测试站，DevTools → Network，勾选 Preserve log。
3. 点击 API 探测，检查 OPTIONS 是否出现、OPTIONS/GET 状态、Access-Control-Allow-Origin、Access-Control-Allow-Methods、Access-Control-Allow-Headers、GET 是否继续以及浏览器是否能读响应正文。请记住当前探测是 GET + 自定义头，不能证明真实 SDK POST/gzip 一定可用。
4. 如果需要更精确的 API 决策，按当前 fork 的源码确定真实方法、路径和必需请求头，再构造低副作用的独立 preflight 测试；不要在未核实接口副作用前随意发真实 POST 或注册请求。
5. 从可信的本机流程取得一条当前有效媒体 URL，粘贴后分别选择 `bytes=0-1023`、`bytes=1024-2047` 和 `bytes=1048576-1049599` 测试。每次点击只请求一个区间；同一 URL 的各区间使用同一编号。记录是否 206、正文是否读满 1024 字节，以及 Content-Range / Content-Length / Accept-Ranges 是否可读。
6. 对 3～5 条不同剧集/清晰度/动态 CDN host 的 URL 手动重复上述步骤。每次更换 URL 后改用新的样本编号；页面累计保存的只是主机名、区间和结果，不保存完整 URL。当前 3 个样本的前两个区间已由用户实测 6/6 通过；1 MiB 区间待测。所有 URL 只能在用户本机临时使用，切勿粘贴进 GitHub issue、聊天记录或开发日志。
7. 点击“检测浏览器能力”，保存脱敏诊断 JSON。分别在桌面 Chrome、Android Chrome、iOS Safari 测试，记录版本与设备。
8. 如果分享 JSON，请在分享前检查文件；报告不会包含 URL query，但保留页面 Origin 和 User-Agent 用于解释浏览器环境。
9. 测完清空媒体地址框。禁止导出含原始签名 URL 的 HAR / Network 请求详情。

## 5. 实测结果矩阵

| 日期 | 浏览器/系统 | 项目 | 实测观察 | 结论 |
|---|---|---|---|---|
| 2026-11-29（用户提供结果） | 未提供 | 主 API GET + 自定义头 | TypeError；约 98 ms；浏览器未向 JavaScript 暴露响应 | 失败现象已观察，根因未确认 |
| 2026-11-29（用户提供结果） | 未提供 | 备用 API GET + 自定义头 | TypeError；约 120 ms；浏览器未向 JavaScript 暴露响应 | 失败现象已观察，根因未确认 |
| 2026-11-29（用户提供结果） | 未提供 | 媒体 Range 首次抽样 | Host `v3-reading-video.qznovelvod.com`；HTTP 403；189 ms；读取媒体字节 0；Content-Type `video/mp4` 可读；Content-Range、Content-Length、Accept-Ranges 显示“未暴露/无此头” | 已观察到可读的 403 响应；首轮探测只显式发送 Range，尚未匹配旧版代理的 Accept/no-referrer 条件；原因未确认，不能据此认定 Range 不支持。头部“未暴露”不等于源站未返回。 |
| 2026-11-30（用户提供结果） | 未提供 | 媒体 Range 开头区间复测 | Host 与最终 Host 均为 `v3-reading-video.qznovelvod.com`；无重定向；HTTP 206；136 ms；`bytes=0-1023`；Content-Range `bytes 0-1023/5601779`；Content-Length 1024；浏览器读取 1024 字节；Accept-Ranges 未暴露/无此头 | **单个 URL 的开头区间已精确通过**：状态、Content-Range、Content-Length、实际正文长度一致。Accept-Ranges 未暴露不影响这次结果；非零偏移和其他剧集仍待测，尚不能推断 CENC/播放器可用。 |
| 2026-11-30（用户提供结果） | 未提供 | 3 个样本的开头+近端偏移（6 次） | 三个样本均为 `v3-reading-video.qznovelvod.com`、无重定向、HTTP 206；所有请求都读到 1024 字节，Content-Length 1024，Content-Range 与区间精确吻合；文件总长度依次为 24371281、9462706、13610636 字节；耗时依次为 29/24、354/30、320/24 ms；Accept-Ranges 未暴露/无此头 | **6/6 精确通过**：每条样本的 `bytes=0-1023` 与 `bytes=1024-2047` 均成功。只证明这三条当前有效 URL 的近端 Range，尚未验证 1 MiB 偏移、CENC 解密、seek 或播放。 |
| 2026-11-29（用户提供结果） | 未提供 | MSE/MMS、HEVC、WebCrypto、OPFS | 安全上下文是；MSE 可用、MMS 不可用；示例 hvc1/hev1 被 MSE 声明支持；原生 video HEVC 返回 probably；AES-CTR 调用成功；OPFS 与 Service Worker API 存在；MediaCapabilities 示例均为 true | 本浏览器能力快照，不代表真实片源可播放 |
| 待测 | Android Chrome | API + Range + 浏览器能力 | 尚未提供结果 | 未知 |
| 待测 | iOS Safari | API + Range + 浏览器能力 | 尚未提供结果 | 未知 |
| 待测 | 目标设备 | SDK/CENC/播放端到端 | 功能尚未实现 | 未知/未开始 |

**本次结果的限制：**首轮媒体 Range 曾返回 HTTP 403；后续用户对 3 条不同样本手动完成 6 次请求，`bytes=0-1023` 与 `bytes=1024-2047` 全部精确通过。下一步增加 `bytes=1048576-1049599` 验证远端偏移，之后仍需用确定性 fixture 验证 CENC 分段解密。

## 6. 如何解释结果

- OPTIONS 成功但真实请求失败：检查实际请求头、重定向和响应 CORS 头，不能只看预检。
- 探测 GET 能读到 4xx：只证明该次 GET 响应可读，不证明 SDK 正式请求成功。
- Fetch TypeError 且 DevTools 证据不足：写“浏览器无法读取，根因待确认”，不要写“CORS 已证实”。
- API 不可读但媒体 Range 可读：继续研究“最小 API 回退 + 浏览器直连视频”。
- 媒体返回 403：记录最终响应主机与是否重定向；重取新鲜 URL 后复测。如果仍 403，再对 3～5 条不同分集/动态 CDN 主机测试，并对照 `p.hiu.us.kg` 旧版代理同一分集是否可播放。不要分享完整 URL，也不要把签名地址存进 HAR。
- 媒体返回 206 但 JS 读不到完整 1024 字节正文：不能算该区间 Range 直连成功。远端偏移应另外抽样，因为前两个近端区间成功不证明大偏移/seek 一定成功。正文读满但 Content-Range 未暴露时，只能记为正文可读，实际偏移仍未独立核验。
- 正文可读但 Content-Range 不可见：在 DevTools 检查源站是否实际返回该头，再评估是否存在其他稳定定位方案。
- 浏览器报告 MSE/MMS/HEVC 支持：只说明该示例 codec 声明可能受支持，不能代替真实片源解密、播放、seek 验收。
- 媒体 CDN 普遍不允许跨域读取正文：纯网页媒体直连存在硬障碍，先评估旧 CF 回退和原生客户端，不要提前开发完整播放器。
- API 与媒体都可读：才进一步决定 SDK adapter 或混合架构；仍需单独验证签名、匿名设备、gzip、CENC 和实际视频格式。

## 7. 新结果记录模板

新增实测记录只写日期与时区、浏览器版本、操作系统、部署 Origin、探测类型、状态码、正文可读性、必要的非敏感头、失败阶段与结论。不得写完整媒体 URL、query、Cookie、设备 ID、匿名档案或内容密钥。


## 8. 诊断器 v0.0.5：一键综合测试

新版提供“运行全部诊断”入口，按顺序执行媒体 Range、主/备用 API、浏览器能力与 CENC WASM ping。单项失败会进入汇总报告，但不会阻止其他独立检查。

- 每行输入一条当前有效 HTTPS 媒体 URL，最多 5 条；不接受重复地址、带用户名密码的 URL 或非 HTTPS URL。地址只在页面内存中使用，任务完成会清空批量输入框和活动地址。
- 默认选“补齐缺口”：每个样本只测试 `bytes=1048576-1049599`。历史已有的 6 次近端成功会作为历史证据保留，不冒充新部署的实时结果。
- “全量复测”模式每个样本顺序测试 `bytes=0-1023`、`bytes=1024-2047`、`bytes=1048576-1049599`。最多 15 次 Range 请求，每次只读取 1024 字节；请求之间串行间隔 250 ms，不并发请求、不读取整集。
- 报告汇总本轮 API 可读数、Range 精确通过数、能力快照、CENC ping、失败项与跳过项。导出使用字段白名单，并包含历史 6/6 近端 Range 的独立说明，不包含完整 URL、path/query、Cookie、响应正文、设备 token 或内容密钥。
- API 的 Fetch TypeError 不能由页面单独归因为 CORS。仅在其失败时补充 DevTools Network 中必要的 OPTIONS/GET 和相关 CORS 响应头，不需要分享完整 HAR 或带签名请求。
