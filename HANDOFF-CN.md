# 贝小果 Next 当前交接状态

> 本文件是下一轮 GPT 的工作快照。入口与强制规则见 START-HERE-CN.md、AGENTS.md。每轮接手都必须重新核对 GitHub 当前 HEAD 与 CI。

## 当前任务与定位

- 仓库：https://github.com/xiaobei206/beixiaoguo-CF-next
- 分支：main
- 角色：客户端直连实验/下一代重构线，不是生产版本。
- 生产维护线：https://github.com/xiaobei206/beixiaoguo-CF
- 核心目标：尽可能由浏览器直接访问红果媒体 CDN，在本地解密与播放，减少视频经 CF 中转；如果 API CORS 不可用，评估最小控制面回退。
- 当前阶段：阶段 0，增强后的浏览器诊断器；尚未实现客户端直连播放。

## 本轮实际改动

- 增加浏览器能力检测：MSE、MMS、示例 HEVC hvc1/hev1 codec 声明、渐进式 video 的 canPlayType、MediaCapabilities 示例解码信息、WebCrypto AES-CTR、OPFS、Service Worker。
- 媒体 Range 结果新增 Content-Range、Content-Length、Accept-Ranges 和 Content-Type 的 JavaScript 可读性展示。
- 增加本地生成的脱敏 JSON 导出功能，采用白名单字段，不导出完整媒体 URL、query、响应正文、Cookie、token 或密钥。
- 修正探测请求的超时生命周期：body 读取也受超时信号约束，不仅仅是等待响应头。
- 明确 API 探测使用 GET + 无效自定义头，不等于真实 SDK POST/gzip 请求；真实方法与请求头仍需按当前 SDK 源码核对。
- 扩展自动化测试，覆盖新按钮、Range 响应头、安全报告白名单与能力检测不访问网络。

## CI 调试记录

- 第一次运行 Run #6（提交 40da2a2761803286ea4d5033ff77d8bd49343905）失败，原因是脱敏测试把对象直接传给要求字符串的断言；7/8 项通过，失败项属于测试断言写法错误，不代表真实浏览器功能已测试或失败。已修正为对白名单输出对象检查键是否存在。
- 本轮同步给 CI 增加 node --check assets/probe.js 与 node --check assets/report.js，防止前端模块语法错误漏过仅仅读文件的静态测试。
- 修正后的提交 CI 必须重新核验，未通过前不宣告完成。

## 验证状态

- 最新功能提交：6b34dafcc3596f90451e2069c80ab5c1acd0b36b；请每次接手实时核对当前 main HEAD。
- 本轮最新功能提交的 GitHub CI Run #8 已成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46275778593。该提交执行 npm run build、前端 JS 语法检查和 npm test；它不验证真实上游 CORS 或媒体播放。
- 真实 HTTPS 浏览器上游结果仍未知：主 API、备用 API、多个动态媒体 CDN 的 Range CORS 尚未实测。
- MSE/MMS、HEVC 与 WebCrypto 的能力探测仅报告浏览器 API/示例 codec 支持，不能证明真实媒体播放成功。
- 尚无浏览器 SDK adapter、客户端 CENC 处理管线、播放器或本地媒体缓存。

## 当前代码与测试入口

- 新增安全静态构建：npm run build，将白名单网页文件复制到 dist/；dist/ 已加入 .gitignore。
- 创建 Pages / Worker 的逐步教程：docs/WORKERS-AND-PAGES-SETUP-CN.md。

## Cloudflare 部署说明

- 已新增 docs/WORKERS-AND-PAGES-SETUP-CN.md，逐步说明独立 Pages 测试项目创建、GitHub 授权、构建参数、验证、回滚，以及未来 Worker / Pages Functions 的选择。
- 新增 npm run build，生成白名单 dist/，仅包含 index.html 和 assets 下三个浏览器文件，避免公开发布仓库中的开发文档、交接记录和测试。
- CI 已增加静态构建步骤；最新功能提交 Run #8 已成功。本次后续纯文档同步提交也会触发 CI，新 GPT 仍需检查最新 Run。
- 当前建议只创建独立 Pages 测试站。尚未要求创建 Worker，也没有声称已在 Cloudflare 实际创建/部署资源。

## 当前首要任务

先让本次 CI 通过，再将诊断器部署到独立 HTTPS 测试站（不得覆盖生产 p.hiu.us.kg 或修改生产 Worker 路由）。使用桌面 Chrome 先测 API GET + 自定义头和 3～5 条不同媒体来源的 Range；随后用 Android Chrome、iOS Safari 补充结果。不要在真实网络证据到位之前实现完整播放器或浏览器 SDK adapter。

具体操作与判读规则见 docs/direct-connect-validation.md 和 docs/TEST-AND-DEPLOY-CN.md。
