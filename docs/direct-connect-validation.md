# 客户端直连可行性验证与结果表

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

- 开发者手动输入一条当前有效的 HTTPS 媒体 URL 后，由用户点击触发 Range: bytes=0-1023 请求。
- 显示状态、读取字节数，以及 JavaScript 实际可读的 Content-Range、Content-Length、Accept-Ranges、Content-Type。
- 对 Content-Range / Accept-Ranges 显示“未暴露/无此头”，意味着 JavaScript 无法读取；需要借助 DevTools 确认服务端是否真的没有返回该头。
- 若服务器忽略 Range 并返回 200，前端会在接收响应头后取消响应体，不主动读取整集。
- Fetch TypeError 可能来自 CORS、DNS、TLS、连接或重定向，不能单独归因为 CORS。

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
5. 从可信的本机流程取得一条当前有效媒体 URL，粘贴后手动测试 1 KiB Range。记录是否 206、正文是否可读、Content-Range / Content-Length / Accept-Ranges 是否可读。
6. 对 3～5 条不同剧集/清晰度/动态 CDN host 的 URL 重复测试，减少单样本偏差。所有 URL 只能在用户本机临时使用，切勿粘贴进 GitHub issue、聊天记录或开发日志。
7. 点击“检测浏览器能力”，保存脱敏诊断 JSON。分别在桌面 Chrome、Android Chrome、iOS Safari 测试，记录版本与设备。
8. 如果分享 JSON，请在分享前检查文件；报告不会包含 URL query，但保留页面 Origin 和 User-Agent 用于解释浏览器环境。
9. 测完清空媒体地址框。禁止导出含原始签名 URL 的 HAR / Network 请求详情。

## 5. 实测结果矩阵

| 日期 | 浏览器/系统 | 项目 | 实测观察 | 结论 |
|---|---|---|---|---|
| 2026-11-29（用户提供结果） | 未提供 | 主 API GET + 自定义头 | TypeError；约 98 ms；浏览器未向 JavaScript 暴露响应 | 失败现象已观察，根因未确认 |
| 2026-11-29（用户提供结果） | 未提供 | 备用 API GET + 自定义头 | TypeError；约 120 ms；浏览器未向 JavaScript 暴露响应 | 失败现象已观察，根因未确认 |
| 待测 | 待提供 | 3～5 条媒体 Range CORS | 尚未提供有效媒体 URL 的探测结果 | 未知，当前最高优先级 |
| 2026-11-29（用户提供结果） | 未提供 | MSE/MMS、HEVC、WebCrypto、OPFS | 安全上下文是；MSE 可用、MMS 不可用；示例 hvc1/hev1 被 MSE 声明支持；原生 video HEVC 返回 probably；AES-CTR 调用成功；OPFS 与 Service Worker API 存在；MediaCapabilities 示例均为 true | 本浏览器能力快照，不代表真实片源可播放 |
| 待测 | Android Chrome | API + Range + 浏览器能力 | 尚未提供结果 | 未知 |
| 待测 | iOS Safari | API + Range + 浏览器能力 | 尚未提供结果 | 未知 |
| 待测 | 目标设备 | SDK/CENC/播放端到端 | 功能尚未实现 | 未知/未开始 |

**本次结果的限制：**用户粘贴的页面输出没有包含浏览器版本、操作系统、测试站 Origin 或 DevTools Network 细节。API 失败暂时只能记为 Fetch TypeError；不能据此认定 CORS 已证实。此次输出中媒体 Range 仍显示“等待手动测试”，尚未提供真实媒体 URL 的 Range 结果，所以视频字节能否直连仍然完全未知。

## 6. 如何解释结果

- OPTIONS 成功但真实请求失败：检查实际请求头、重定向和响应 CORS 头，不能只看预检。
- 探测 GET 能读到 4xx：只证明该次 GET 响应可读，不证明 SDK 正式请求成功。
- Fetch TypeError 且 DevTools 证据不足：写“浏览器无法读取，根因待确认”，不要写“CORS 已证实”。
- API 不可读但媒体 Range 可读：继续研究“最小 API 回退 + 浏览器直连视频”。
- 媒体返回 206 但 JS 读不到正文：不能算 Range 直连成功。
- 正文可读但 Content-Range 不可见：在 DevTools 检查源站是否实际返回该头，再评估是否存在其他稳定定位方案。
- 浏览器报告 MSE/MMS/HEVC 支持：只说明该示例 codec 声明可能受支持，不能代替真实片源解密、播放、seek 验收。
- 媒体 CDN 普遍不允许跨域读取正文：纯网页媒体直连存在硬障碍，先评估旧 CF 回退和原生客户端，不要提前开发完整播放器。
- API 与媒体都可读：才进一步决定 SDK adapter 或混合架构；仍需单独验证签名、匿名设备、gzip、CENC 和实际视频格式。

## 7. 新结果记录模板

新增实测记录只写日期与时区、浏览器版本、操作系统、部署 Origin、探测类型、状态码、正文可读性、必要的非敏感头、失败阶段与结论。不得写完整媒体 URL、query、Cookie、设备 ID、匿名档案或内容密钥。
