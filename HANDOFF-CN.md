# 贝小果 Next 当前交接状态

## 最新媒体 Range 结果与本轮修订（2026-11-29）

- 用户提供的首轮媒体 Range 输出：主机名 `v3-reading-video.qznovelvod.com`，HTTP 403，189 ms，媒体字节 0，Content-Type `video/mp4` 可读；Content-Range、Content-Length、Accept-Ranges 显示“未暴露/无此头”。
- 这只证明浏览器读取到了一个可读的 403 HTTP 响应，**不证明 CDN 不支持 Range**。页面“未暴露/无此头”也不能证明源站确实没有返回相应头。
- 对照旧版生产仓库的媒体 Range 读取代码，服务端上游请求使用 `Range` 与 `Accept: video/mp4,application/octet-stream;q=0.9,*/*;q=0.1`，且未显式发送 Referer。首轮 Next 探测只指定了 Range，因此请求条件有差异。
- 当前维护仓库 main 功能/测试提交 `3c5b1482cc7ef60fe5f373e60061fe788d3648af` 的 CI 已通过。后续若交接文档本身继续提交，需把新 CI 与功能验证分开核对。本轮 Next 探测修订：匹配旧版代理的 Accept、设置 `referrerPolicy: "no-referrer"`，并显示请求 Host、最终响应 Host、是否重定向；报告只保留主机名、布尔值和固定请求配置标识，绝不包含完整 URL/query/正文。静态资源与可见诊断器版本更新到 0.0.2。Run [#46281463269](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46281463269) 暴露新测试 Accept 正则转义错误；修正该项后，Run [#46281672270](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46281672270) 又发现旧版取消提示断言不匹配新代码，以及验证文档缺少强制短语“真实媒体 URL”。两项契约已同步修正；功能、安全边界与文档修正对应的 CI Run [#46281938674](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46281938674) 已成功（`npm run build`、JS 语法检查、`npm test` 全部通过）。这只证明代码/自动测试通过，未验证真实上游网络。
- **部署后的第一动作：**从贝小果正常播放流程重新复制一条新鲜的上游地址，立即在 Next 页面重测；只回报状态码、耗时、请求 Host/最终响应 Host、重定向标志、读取字节及可读头。不要把完整地址发入聊天、issue、日志或 HAR。
- 若仍为 403，先对 3～5 条刚取得的新鲜 URL 抽样，再判断是否有普遍的浏览器直连障碍。仍需区分签名时效、上游访问策略、Origin/IP/User-Agent 差异与 CDN Range 行为。媒体 Range 尚未通过，原因也未证实。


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
- 手动测试当前有效 HTTPS 媒体 URL 的 1 KiB Range，显示状态、读取字节数，以及 JavaScript 可读的 Content-Range、Content-Length、Accept-Ranges、Content-Type。对意外返回 200 的响应取消响应体。
- 检测 MSE、MMS、示例 HEVC codec、video.canPlayType、MediaCapabilities、WebCrypto AES-CTR、OPFS、Service Worker。
- 本地生成脱敏 JSON 报告，使用字段白名单；不导出完整媒体 URL、query、响应正文、Cookie、token 或密钥。
- `npm run build` 将白名单静态文件复制到 `dist/`，避免把开发文档、测试和交接规则公开部署。
- Pages / Workers 创建说明见 `docs/WORKERS-AND-PAGES-SETUP-CN.md`。没有声称已实际操作 Cloudflare 控制台或创建了部署资源。

## 初步真实浏览器结果（2026-11-29，来自用户粘贴结果）

- 主匿名 API：GET + 无效自定义头，Fetch 报 `TypeError`，约 98 ms。
- 备用播放 API：GET + 无效自定义头，Fetch 报 `TypeError`，约 120 ms。
- 这只证明浏览器未向 JavaScript 暴露本次探测响应。因为缺少 DevTools Network 的 OPTIONS/GET 状态及响应头，不能下结论说已证实 CORS；DNS、TLS、连接失败或跨域重定向等仍未排除。
- 能力快照：安全上下文为是；MSE 可用、MMS 不可用；示例 hvc1/hev1 的 MSE 支持声明为真；原生 video HEVC 返回 `probably`；WebCrypto AES-CTR 调用成功；OPFS 与 Service Worker API 存在；MediaCapabilities 示例的 supported/smooth/powerEfficient 均为 true。
- 用户提供的输出没有包含浏览器版本、操作系统、部署 Origin 或 Network 详情。能力快照不能证明真实红果片源可解密或播放。
- **媒体 Range 首轮已观察到 HTTP 403，但根因未确定。** 不要先开发完整播放器或 SDK adapter；先部署探测器 0.0.2，再按上方步骤用新鲜 URL 重测。记录详情见 `docs/direct-connect-validation.md`。

## CI 与验证纪律

- 仓库 CI 执行静态构建、前端 JavaScript 语法检查和自动测试。CI 通过不验证真实上游 CORS、CENC、视频解码或端到端播放。
- 本轮文档更新先触发 CI Run #12/#13 失败，原因是自动测试约定验证文档必须包含精确短语“真实媒体 URL”；没有业务代码失败。已在提交 `40c0ce30778e2d89fc7859994a0f7da0e6fdd64f` 恢复该短语，最新已核验 CI Run #14 成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46277483451。
- 早前 Cloudflare 日志曾检出旧提交 `1d102dbe31a616bfb5bf03c959459bab2e6bf84c`，其 `package.json` 缺少 `build` 脚本，所以 `npm run build` 必然失败。当前 `main` 已包含该脚本。若仍见此错误，检查 Pages 所连接的仓库、生产分支和实际部署 SHA，确认部署最新 `main`，不要把构建命令改成 `exit 0` 绕过安全构建。

## 当前首要任务

1. 优先用诊断器输入一条当前有效的 HTTPS 媒体 URL，点击“测试 1 KiB Range”；核对是否 206、JS 是否读到正文，以及 Content-Range / Content-Length / Accept-Ranges 是否可读。
2. 对 3～5 条不同剧集、清晰度或动态 CDN host 重复测试。完整媒体 URL 只留在用户本机页面中，不要发进聊天、GitHub issue、日志或 HAR。
3. API 方面在 Chrome DevTools → Network 勾选 Preserve log 后重新手动探测，确认 OPTIONS 是否出现、OPTIONS/GET 状态和 Access-Control-Allow-* 头。分享时只提供脱敏状态与必要响应头，不要提供完整媒体 URL。
4. 基于 API + Range 的真实结果再判断全直连或“最小 API 回退 + 媒体直连”的混合架构。随后才补充 Android Chrome、iOS Safari 和目标设备验证。

具体步骤见 `docs/direct-connect-validation.md` 和 `docs/TEST-AND-DEPLOY-CN.md`。
