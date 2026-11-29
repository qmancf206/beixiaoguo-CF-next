# 贝小果 Next 当前交接状态

## 最新实测与本轮开发（2026-11-30）

- 用户提供的媒体 Range 结果：请求与最终 Host 均为 `v3-reading-video.qznovelvod.com`；无重定向；HTTP 206；136 ms；请求 `bytes=0-1023`；Content-Range `bytes 0-1023/5601779`；Content-Length 1024；浏览器实际读取 1024 字节；Accept-Ranges 未暴露/无此头。
- **本次单 URL 的文件开头区间精确通过。** 206、Content-Range、Content-Length 与实际读取长度吻合。Accept-Ranges 未暴露不影响该结论。之前的 403 作为历史样本保留，不能证明 CDN 永久拒绝或支持 Range。
- 当前下一步是验证非零偏移和跨剧集稳定性，不是提前实现 CENC 或播放器。探测器 0.0.3 提供 `bytes=0-1023` 与 `bytes=1024-2047` 两个手动选项，并按样本编号累计脱敏结果。
- **每次点击只发起一个 1 KiB 请求。** 用户需要手动换 URL、切换区间和样本编号；不自动循环、不批量请求。完整 URL/query 只在当前输入框临时使用，不进入报告或日志。
- 功能提交 `3372bd2165486e4e98689c048497a56d12beb317` 的 CI Run #21 曾因验证文档缺少精确短语“真实媒体 URL”而失败（15/16）；文档补回固定短语后，修正提交 `fbdf47ccb514f8e2412598e512b6aad664b99409` 对应 CI Run [#46285872321](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46285872321) 已通过：静态构建、4 项 Node 语法检查、16/16 自动测试全部成功。CI 通过不代表线上页面已部署，也不代表真实设备已完成非零偏移测试。

> 本文件是下一轮 GPT 的工作快照。入口与强制规则见 START-HERE-CN.md、AGENTS.md。每轮接手都必须重新核对 GitHub 当前 HEAD 与 CI。

## 当前任务与定位

- 仓库：https://github.com/xiaobei206/beixiaoguo-CF-next
- 分支：main
- 角色：客户端直连实验/下一代重构线，不是生产版本。
- 生产维护线：https://github.com/xiaobei206/beixiaoguo-CF
- 核心目标：尽可能由浏览器直接访问红果媒体 CDN，在本地解密与播放，减少视频经 CF 中转；如果 API CORS 不可用，评估最小控制面回退。
- 当前阶段：阶段 0，增强后的浏览器诊断器；尚未实现客户端直连播放。

## 已有诊断功能

- 手动探测主 API 与备用播放 API：只读 GET + 故意无效的自定义签名头；不访问匿名设备注册接口，不自动注册或重置设备。
- 手动测试当前有效 HTTPS 媒体 URL 的一个 1 KiB Range；可选择文件开头或非零偏移区间。每次点击只发一个请求，支持最多 5 个样本编号的手动累计。
- 对 206 检查可读 Content-Range 是否准确匹配所选偏移、Content-Length（若可读）是否为 1024，以及正文是否完整读取 1024 字节；正文可读但 Content-Range 不可见时标为部分验证。对所有非 206 响应取消响应体。
- 展示请求 Host、最终响应 Host、重定向、状态、时间、读取字节数与可读响应头。脱敏 JSON schema v3 使用字段白名单，不导出完整 URL、query、正文、Cookie、token 或密钥。
- 检测 MSE、MMS、示例 HEVC codec、video.canPlayType、MediaCapabilities、WebCrypto AES-CTR、OPFS、Service Worker。
- `npm run build` 将白名单静态文件复制到 `dist/`，避免将开发文档、测试与交接规则一起公开部署。
- Pages / Workers 创建说明见 `docs/WORKERS-AND-PAGES-SETUP-CN.md`。没有声称已实际操作 Cloudflare 控制台或创建了部署资源。

## 初步真实浏览器结果

- 主匿名 API：GET + 无效自定义头探测返回 Fetch `TypeError`，约 98 ms。
- 备用播放 API：GET + 无效自定义头探测返回 Fetch `TypeError`，约 120 ms。因为没有 DevTools Network 的 OPTIONS/GET 状态和 Access-Control-Allow-* 头，根因仍未确认，不能直接断言已证实 CORS。
- 浏览器能力快照：安全上下文为是；MSE 可用、MMS 不可用；示例 hvc1/hev1 的 MSE 支持声明为真；原生 video HEVC 返回 `probably`；WebCrypto AES-CTR 调用成功；OPFS 与 Service Worker API 存在；MediaCapabilities 示例的 supported/smooth/powerEfficient 均为 true。浏览器与系统版本未提供。
- 媒体 Range 的历史首次样本曾返回 HTTP 403（189 ms），原因未知；2026-11-30 的新样本已在文件开头区间返回 206，并精确读取 1024 字节。非零偏移、其他剧集、Android Chrome、iOS Safari 和实际播放均未验证。

## CI 与验证纪律

- CI 执行静态构建、前端 JavaScript 语法检查和自动测试。CI 不验证真实上游 CORS、CENC、视频解码或端到端播放。
- 本轮提交后需实时核对新 commit 对应的 Actions run；若失败，修复后再更新本节，不能将旧 Run 当成新 Run 的结果。
- 不声称 Cloudflare Pages 已部署 0.0.3；需通过线上页脚版本确认实际静态资源更新。

## 当前首要任务

1. 更新独立 Next 测试站到诊断器 0.0.3，先确认页脚显示 0.0.3；不能覆盖生产 p.hiu.us.kg，也不修改生产 Worker。
2. 对同一条当前有效媒体 URL，样本编号选 1，先测 `bytes=0-1023`，再切到 `bytes=1024-2047`；每次点击只发一个请求。
3. 再对 2～4 条不同剧集 URL 重复两个区间测试，样本编号依次改为 2～5。不要把完整 URL 发到聊天或 GitHub；只提供脱敏状态、区间、Content-Range、Content-Length、读取字节数、耗时、Host 与重定向信息。
4. API TypeError 仍需 DevTools Network 的 OPTIONS/GET 与 Access-Control-Allow-* 证据，随后再决定最小 API 回退还是客户端 SDK。
5. 只有跨 URL 的 Range 稳定性与 SDK/API 访问边界清楚后，才进入浏览器 SDK adapter、CENC 分段解密和播放器方案。

具体验证步骤见 `docs/direct-connect-validation.md` 与 `docs/TEST-AND-DEPLOY-CN.md`。
