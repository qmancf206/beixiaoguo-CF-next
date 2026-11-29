# 客户端直连可行性验证与结果表

## 1. 目标和边界

本测试只回答浏览器能否在当前 HTTPS 来源读取红果 API 响应和媒体 Range 响应。它不证明匿名 SDK 协议已完成，也不证明播放/解密已完成。

阶段 0 必须优先完成，避免在真正的浏览器权限未知时盲目开发整条链路。

## 2. 源码中已识别的 API 域名

- 主 API：api5-normal-sinfonlinea.fqnovel.com
- 备用播放 video_tab API：api5-normal-sinfonlineb.fqnovel.com
- 匿名设备注册域名：log5-applog-lq.fqnovel.com

这些域名来源于此前对 xiaobei206/openhongguo 的源码检查。再次开发 SDK 时必须实时核对仓库当前源码。探测页面刻意不请求注册域名。媒体 CDN 地址由播放模型动态返回，不应假设所有媒体都来自同一主机。

## 3. 当前诊断页面做什么

- 页面加载后不自动访问上游。
- 用户点击 API 探测后，页面对主 API 和备用播放 API 发起只读 Fetch；使用故意无效的签名占位值，以便观察浏览器真实 preflight。它不会访问注册接口。
- 即使 Fetch 能读到 4xx 响应，也只表示这次探测请求可读，不表示 SDK 的真实签名或业务请求成功。
- 用户手动粘贴当前有效 HTTPS 媒体 URL 后，可以发起 Range: bytes=0-1023。
- 若媒体服务忽略 Range 并返回 200，前端应立即取消响应体，不能继续读整集。
- 诊断日志只应记录 host、状态码、耗时、响应类型、Content-Range 可见性和读取字节数，不记录完整 URL/query。
- Fetch TypeError 可能源于 CORS、DNS、TLS、网络、重定向等，不能单独定性为 CORS。

## 4. 建议实测步骤

1. 将页面部署到独立 HTTPS 测试站，不能覆盖生产 p.hiu.us.kg；也不要修改 w.hiu.us.kg 的生产 Worker 路由。
2. 在桌面 Chrome 打开测试站，DevTools → Network，勾选 Preserve log，并过滤 fqnovel.com。
3. 点击 API 探测按钮，分别观察两个 API 的 OPTIONS 和后续请求。
4. 记录 OPTIONS 是否发出、HTTP 状态、Access-Control-Allow-Origin、Access-Control-Allow-Methods、Access-Control-Allow-Headers、GET 是否继续、JS 是否能够读取响应。
5. 若请求失败，观察失败发生在 DNS/TLS、OPTIONS、实际 GET、重定向或正文读取阶段。只记必要结果，不要分享完整 HAR 或签名请求头。
6. 用开发者本机流程取得当前有效的媒体 URL，粘贴后只做 1 KiB Range。检查状态、正文可读性、字节数量、Content-Range 是否可见。
7. 测完清空输入框。完整视频 URL、签名 query、Cookie、设备 token 和内容密钥都不得写到聊天、截图公开附件、GitHub issue 或开发日志。
8. 再分别在 Android Chrome 和 iOS Safari 重复关键路径。

## 5. 实测结果矩阵

没有真实结果时必须保留“未知/待测”，不能根据源码或 CI 自行填成功/失败。

| 日期 | 浏览器/系统 | 项目 | 实测观察 | 结论 |
|---|---|---|---|---|
| 待测 | 桌面 Chrome | 主 API OPTIONS + Fetch | 尚无真实浏览器结果 | 未知 |
| 待测 | 桌面 Chrome | 备用播放 API OPTIONS + Fetch | 尚无真实浏览器结果 | 未知 |
| 待测 | 桌面 Chrome | 视频 Range 正文与响应头 | 尚无真实媒体 URL 实测 | 未知 |
| 待测 | Android Chrome | API + Range | 尚未进行设备测试 | 未知 |
| 待测 | iOS Safari | API + Range | 尚未进行设备测试 | 未知 |
| 待测 | 目标设备 | SDK/CENC/播放端到端 | 功能尚未实现 | 未知/未开始 |

## 6. 如何解释结果

- OPTIONS 成功但实际 Fetch 失败：继续查请求头许可、重定向、网络和实际响应的 CORS 头，不要只看 OPTIONS。
- 真实 Fetch 能读到 4xx：说明当前探测响应可读，不说明有效签名/业务请求成功。
- Fetch 直接抛 TypeError，且 DevTools 不足以区分原因：写“浏览器无法读取，根因待确认”，不要写“CORS 已证实”。
- API 能读而媒体 Range 不可读：优先评估只对 API 做最小服务端回退，媒体继续直连。
- 媒体返回 206 但 JS 读不到正文：不能记为 Range 直连成功。
- 媒体返回 200 且忽略 Range：必须取消正文。可读不代表适用于按需解密和 seek。
- 正文可读但 Content-Range 不可见：检查 Access-Control-Expose-Headers，不能默认播放器能获知所需偏移信息。
- API 和媒体均可读：才进入 SDK/CENC 阶段；仍需单独验证真实签名请求、gzip、播放模型、解密和编码支持。
- 注册接口尚未验证：不能宣称浏览器 SDK 可以完全独立初始化。

## 7. 新结果记录模板

新增实测记录只写：
- 日期与当地时区；
- 浏览器版本、操作系统和部署来源；
- 探测类型（主 API、备用 API 或 Range）；
- OPTIONS/实际请求状态，响应正文是否可读；
- 允许 Origin/方法/头等必要的非敏感结果；
- 失败阶段与证据；
- 结论和仍未知的部分。

不要写完整媒体 URL、任何签名 query、Cookie、设备 ID、匿名档案或密钥。
