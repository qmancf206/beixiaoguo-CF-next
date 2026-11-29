# 贝小果 Next 当前交接状态

> 本文件是下一轮 GPT 的当前工作快照。历史记录见 DEVELOPMENT-LOG-CN.md；启动流程与硬性规则见 START-HERE-CN.md、AGENTS.md。新对话必须重新核对当前 GitHub HEAD 和 CI。

## 当前任务与项目定位

- 仓库：https://github.com/xiaobei206/beixiaoguo-CF-next
- 主分支：main
- 项目角色：客户端直连实验/下一代重构线，不是生产版本。
- 生产维护线：https://github.com/xiaobei206/beixiaoguo-CF
- 用户核心目标：尽可能让浏览器直接与红果上游交换数据，在本地完成 SDK/CENC/播放与缓存，减少视频经过 CF 中转；若浏览器权限不允许，要评估最小服务端回退，而不是默认全量代理。
- 当前实际阶段：阶段 0 探测页。尚未实现真正的客户端直连播放。

## 本轮文档更新前可核实的基线

- 更新前 main HEAD：63b30e6ae324863bb7c7ededdb6eca0fa318e7b3。本次提交后 SHA 变化，以当前 main HEAD 为准。
- 最近一次已核对 CI：Run #3 对更新前 HEAD 结论 success：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46271219428。
- CI 在 Node 22 下运行 npm test。它只证明自动化测试通过，不验证浏览器 CORS。
- 当前实现文件：index.html、assets/probe.js、assets/style.css、tests/direct-probe.test.mjs。
- 测试约 5 项，接手时重新运行 npm test 确认确切数量。
- 当前页面只在用户明确点击后发起 API 探测或媒体 Range 探测。媒体 Range 为 bytes=0-1023；源站忽略 Range 返回 200 时应取消正文。
- 不自动注册/重置匿名设备；输入 URL 不持久化，完整 URL/query 不输出日志。

## 已有的架构依据

- Android 客户端有 openhongguo SDK 直接请求上游的参考实现，且有本地 CENC/Range 播放参考。
- openhongguo Go 核心存在 WASM 构建和 JS bridge，可注入 transport 与 profile store；Node wrapper 依赖的 Node API 不能直接当成浏览器入口。
- 关键 API 域名和探测步骤见 docs/direct-connect-validation.md；媒体 CDN 来自动态播放模型，不可硬编码假设。
- 旧版 BXG_MEDIA_SECRET 属于 CF 旧媒体会话 token 封装相关实现，不是红果 SDK 主密钥。
- 浏览器 CORS 是真实门槛，API 与媒体 Range 必须分别测试；no-cors 不能让 JS 读取响应正文。

## 尚未获得的证据

- 未在独立 HTTPS 测试域名完成真实主 API OPTIONS/preflight + Fetch。
- 未在独立 HTTPS 测试域名完成备用播放 API 真实验证。
- 未用当前有效真实媒体 URL 证实视频 CDN Range 可跨域读取。
- 未验证匿名注册 API 能否完成浏览器完整协议；当前探测页故意不访问注册。
- 没有浏览器版 SDK adapter、IndexedDB profile store、客户端 CENC、正式播放器、媒体缓存或端到端播放。
- 没有 Android Chrome / iOS Safari 实机端到端结果。
- 当前 CI 不包含真实上游网络测试或实际播放测试。

## 文件索引

- START-HERE-CN.md：新对话唯一接手入口与首轮检查清单。
- AGENTS.md：开发纪律、安全规则与生产边界。
- PROTOCOL.md：技术实施步骤和每阶段验收。
- docs/PROJECT-BOUNDARIES-CN.md：两条开发线分工、架构决策树。
- docs/architecture.md：系统架构。
- docs/direct-connect-validation.md：网络探测操作和实测结果表。
- docs/TEST-AND-DEPLOY-CN.md：测试、独立部署、实测与提交前检查。
- DEVELOPMENT-LOG-CN.md：追加式开发历史。

## 下一步唯一优先事项

在独立 HTTPS 测试站取得真实浏览器证据，补全阶段 0。先用桌面 Chrome 核对主 API 和备用 API 的 Fetch/preflight，再使用开发者本机取得的一条当前有效媒体 URL 做 1 KiB Range 探测。不要将完整 URL 发到 GitHub 或聊天日志，不要部署到生产。

操作详情见 docs/TEST-AND-DEPLOY-CN.md 与 docs/direct-connect-validation.md。若本轮无法代用户操作浏览器，仍须先完成本地可自动化准备，最后准确说明需要用户提供哪些脱敏结果，不要重复询问项目背景。
