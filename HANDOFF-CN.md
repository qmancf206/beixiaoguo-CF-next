# 贝小果 Next 当前交接状态

> 本文件是下一轮 GPT 的当前工作快照。历史记录见 DEVELOPMENT-LOG-CN.md；启动流程和硬性规则见 START-HERE-CN.md、AGENTS.md。新对话必须重新核对最新 GitHub HEAD 与 CI。

## 当前任务与定位

- 仓库：https://github.com/xiaobei206/beixiaoguo-CF-next
- 分支：main
- 角色：客户端直连实验/下一代重构线，不是生产版本。
- 生产维护线：https://github.com/xiaobei206/beixiaoguo-CF
- 用户目标：尽可能让浏览器直接和红果上游交换数据，本地完成 SDK/CENC/播放与缓存，减少视频经 CF 中转；若浏览器权限不允许，评估最小服务端回退，不默认全量代理。
- 当前阶段：阶段 0 探测页。尚未实现真正的客户端直连播放。

## 本次文档迭代基线

- 本次文档统一工作开始前 main HEAD：3e3df6409ae247b7b8ea236e1eb992e9827dfd42。
- 该提交上的 GitHub CI Run #4 已核对为 success：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46272367127。
- 本次提交会更新架构和验证文件，因此 SHA 会变化，且会自动触发新的 CI。请新对话查询当前 main 并查看相应最新 Run，不要把 Run #4 当作新提交的 CI 结果。
- CI 使用 Node 22 运行 npm test；它只证明自动测试通过，不验证真实浏览器 CORS。
- 当前实现文件仍是 index.html、assets/probe.js、assets/style.css、tests/direct-probe.test.mjs；阶段 0 的静态测试约 5 项，下次运行 npm test 确认数量。

## 当前实现与证据边界

- 页面只在用户明确点击后发起 API 探测，或在粘贴媒体 URL 后做 Range: bytes=0-1023 探测。
- 探测不自动注册/重置匿名设备；媒体 URL 不持久化；日志不应输出完整 URL/query。
- 真实主 API preflight/Fetch、备用播放 API、媒体 Range CORS 均未实测。
- 未验证浏览器端 SDK adapter、IndexedDB profile store、客户端 CENC、播放器和媒体缓存。
- 未取得 Android Chrome / iOS Safari 实机端到端结果。
- 当前 CI 不包含真实上游网络请求，不代表播放可用。

## 关键文档

- START-HERE-CN.md：新对话唯一接手入口。
- AGENTS.md：强制规则、生产边界、隐私与证据要求。
- PROTOCOL.md：技术路线和阶段验收。
- docs/PROJECT-BOUNDARIES-CN.md：生产线与 Next 的分工、结果决策树。
- docs/architecture.md：目标架构与实现阶段。
- docs/direct-connect-validation.md：具体探测方法、结果矩阵与解释规则。
- docs/TEST-AND-DEPLOY-CN.md：测试等级、独立部署、实测和提交前清单。
- DEVELOPMENT-LOG-CN.md：追加式历史。

## 下一步唯一优先事项

在独立 HTTPS 测试站取得真实浏览器证据，补全阶段 0。先在桌面 Chrome 检查两个 API 的 OPTIONS/preflight 与 Fetch，再使用开发者本机取得的一条当前有效媒体 URL 做 1 KiB Range 探测。不要将完整 URL 发到 GitHub 或聊天日志，也不要部署到生产。

按 docs/TEST-AND-DEPLOY-CN.md 和 docs/direct-connect-validation.md 操作。无法代用户操作浏览器时，先完成所有可自动化的准备工作，然后准确列出需要用户提供的脱敏结果；不要重复询问项目背景。
