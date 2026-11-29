# 客户端直连可行性验证

## 测试目的
验证目标浏览器能否直接读取 openhongguo 所需的上游 API 响应，以及视频 CDN 是否允许读取媒体 Range 数据。此处只验证浏览器网络权限，不证明匿名 SDK 协议或真实播放已经完成。

## 已从 openhongguo 源码确认的域名
- 主 API：`api5-normal-sinfonlinea.fqnovel.com`
- 播放 V5 的备用 `video_tab` API：`api5-normal-sinfonlineb.fqnovel.com`
- 匿名设备注册：`log5-applog-lq.fqnovel.com`

来源：`xiaobei206/openhongguo/internal/protocol/app.go` 与 `sdk/client.go`。媒体 CDN 是播放模型动态返回的来源域名，不在此处硬编码。

## 探测页行为
- 页面打开时不自动请求上游。
- “测试匿名 API 的浏览器 Fetch”按钮对主 API 和备用播放 API 分别进行一次只读 GET，并附带 SDK 常用的自定义请求头名称以触发浏览器实际的 CORS 预检行为。签名值是故意无效的探测占位值，不用于访问内容；业务请求返回非 2xx 不代表 CORS 一定失败。
- 不探测注册域名，避免自动创建或轮换匿名设备。
- 媒体测试由开发者粘贴一条当前有效的 HTTPS 视频 URL 后明确触发，只发 `Range: bytes=0-1023`。如果服务端忽略 Range 并返回 200，页面会立即取消响应体，避免下载整集。
- 日志仅记录 host、状态码、耗时、响应类型、Content-Range 是否可读和读取字节数；不输出 query 或完整 URL。
- `fetch` 的 TypeError 信息不足以区分 CORS、DNS、TLS、连接和重定向问题，所以诊断结果只能标为“浏览器无法读取，原因待确认”。

## 实测步骤
1. 独立部署到临时 HTTPS 域名，不要覆盖生产 `p.hiu.us.kg`。
2. 在桌面 Chrome 中打开该域名，开发者工具 Network 过滤 `fqnovel.com`，点击 API 探测。
3. 查看是否出现 OPTIONS；记录是否成功、`Access-Control-Allow-Origin`、`Access-Control-Allow-Methods` 和 `Access-Control-Allow-Headers`（仅记录必要字段，不复制任何设备 ID/URL）。
4. 在 Android Chrome 和 iOS Safari 重复。浏览器实现和网络环境可能不同。
5. 使用一条仍有效的上游媒体地址执行 Range 探测，记录状态码、实际读到的字节数以及 `Content-Range` 是否暴露给 JS。
6. 测试完成后清除输入框。不要把完整视频 URL、签名 query、匿名设备档案或内容密钥贴进 GitHub issue/日志。

## 结果记录

| 日期（本地） | 浏览器/系统 | 测试 | 结果 | 备注 |
|---|---|---|---|---|
| 待测 | 桌面 Chrome | 主 API 签名头预检 | 未知 | 尚未进行真实浏览器测试 |
| 待测 | 桌面 Chrome | 备用播放 API 预检 | 未知 | 尚未进行真实浏览器测试 |
| 待测 | 桌面 Chrome | 视频 Range CORS | 未知 | 需要一条有效的上游媒体 URL |
| 待测 | Android Chrome | API + Range | 未知 | 尚未进行真实设备测试 |
| 待测 | iOS Safari | API + Range | 未知 | 尚未进行真实设备测试 |

## 解释规则
- 如果 API 自定义头 preflight 通过且响应可读：只证明该探测路由允许本次浏览器请求头；仍需要真实 SDK 的完整请求做端到端确认。
- 如果 API Fetch 失败：可能是 CORS，也可能是 DNS、TLS、连接或重定向问题；结合 Network 中 OPTIONS/响应头再判定。
- 如果 API 可读但媒体 Range 不可读：可研究“CF 只解析播放地址，视频直达用户”的混合架构；不能继续把整集媒体流交给 CF 才声称已经直连。
- 如果媒体只返回 200 而不支持 Range：可读取性虽可能成立，但 seek 和按需 CENC 解密的设计需要另行验证。
- 未测注册接口之前，不宣称客户端 SDK 完全可以独立初始化。
