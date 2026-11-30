# 新对话接手入口：贝小果 Next

> 新开 GPT 对话后，用户只需要说：
>
> **接手 https://github.com/xiaobei206/beixiaoguo-CF-next 开发。**
>
> GPT 必须先读取 GitHub 当前仓库、按本文接手，再直接继续开发；不得让用户重复介绍项目背景，也不得只给泛泛的开发建议。

## 0. 项目一句话说明

这是“贝小果客户端直连”下一代实验仓库。长期目标是：Cloudflare 尽量只分发静态页面和 WASM；浏览器本地运行 openhongguo SDK、保存匿名设备档案、请求红果接口；浏览器直接对视频 CDN 发 Range 请求，并在本机完成 CENC 解密、播放与有界磁盘缓存。

**当前为阶段 0 诊断器 v0.0.5：已有一键综合诊断、Range 批量串行探测、CENC WASM ping 与自动化测试；尚未完成客户端直连播放。** 自动化测试通过不代表上游 CORS 通过。

## 1. 接手者第一轮必须执行的动作

每次新对话必须以 GitHub 当前状态为准。过往对话记忆、本文中的 SHA、旧日志都只是导航，不能替代实时核验。

1. 检查 main 最新提交 SHA、工作流状态、仓库文件树，以及可获取的分支/PR 状态。
2. 按顺序阅读：
   - 本文件 START-HERE-CN.md
   - AGENTS.md：必须遵守的开发规则
   - PROTOCOL.md：技术、安全和实现协议
   - HANDOFF-CN.md：当前真实状态与下一步
   - DEVELOPMENT-LOG-CN.md：历史改动
   - docs/PROJECT-BOUNDARIES-CN.md：两条线分工和阶段路线
   - docs/architecture.md：目标结构和技术限制
   - docs/direct-connect-validation.md：网络实测方法和结果
   - docs/TEST-AND-DEPLOY-CN.md：测试、部署和证据标准
   - docs/WORKERS-AND-PAGES-SETUP-CN.md：Cloudflare Pages / Worker 创建、GitHub 部署和安全配置教程
3. 读当前实际源码与测试：index.html、assets/probe.js、assets/style.css、tests/direct-probe.test.mjs、package.json、.github/workflows/ci.yml。若目录发生变化，以当前仓库为准。
4. 核对交接文档、开发日志和代码是否一致。冲突时先看源码，再修正文档；不猜。
5. 判断用户或上轮对话是否已提供浏览器实测结果。没有就继续做当前能完成的开发和自动化准备；如果唯一剩余阻塞确实需要用户设备手动操作，先完成其他可做工作，再精确说明需要用户提供什么脱敏结果。
6. 用户已经说“开发、修复、继续”时，直接执行能执行的部分，不要重复询问项目目标或只输出计划。

## 2. 双仓库规则

- 生产维护线：xiaobei206/beixiaoguo-CF。负责现有版本稳定和生产故障修复。
- Next 重构线：xiaobei206/beixiaoguo-CF-next。负责客户端直连验证及后续浏览器 SDK、CENC、播放和本地缓存。
- Pages / Workers 是部署组件，不等于两条独立产品线。
- 当前开发应优先推进 Next；未经用户明确要求，不修改生产仓库、生产部署或生产域名。
- Next 暂时优先部署为独立静态 HTTPS 测试站。只有实际证据证明某项服务端能力确实不可避免，才考虑增加最小 Worker 回退。

## 3. 绝对不能违反的约束

- 不得声称客户端直连、CORS、媒体 Range、解密或播放已通过，除非有相应真实浏览器/设备证据。
- npm test 和 GitHub CI 只能证明对应自动测试通过。
- 不使用 mode: no-cors 伪装解决 CORS；opaque response 无法供 SDK 解析或解密。
- 不自动注册、重置或轮换匿名设备；不进行批量上游请求；不下载整集视频作为探测。
- 不把完整播放 URL、签名 query、Cookie、设备 token、匿名设备档案或内容密钥写入日志、测试快照、交接文档或 issue。
- 不修改生产仓库或把 Next 部署到生产，除非用户明确要求。
- 不创建无用分支、不强推、不覆盖未经核对的最新提交；默认沿 main 小步开发。
- 每轮代码、测试或配置变更必须在同一个逻辑提交中更新 HANDOFF-CN.md 和 DEVELOPMENT-LOG-CN.md。
- 必须报告具体改动、测试命令和实际结果；CI 未结束时标为 pending，不能提前宣布通过。
- 如果某个 API 不支持浏览器直连，先判断能否只为该 API 增加最小回退，不能未经论证就让全部视频重新经过 CF。

## 4. 当前技术基线（每次接手仍须重新核验）

截至 2026-11-29 本次核对：

- 本次文档更新前 main HEAD 为 63b30e6ae324863bb7c7ededdb6eca0fa318e7b3。更新后会出现新的 SHA；新对话以实时 main HEAD 为准。
- Node.js 构建与测试由 Node 22 执行；部署构建命令为 npm run build，自动测试命令为 npm test。
- CI 工作流在 push 到 main 和面向 main 的 PR 上先运行 npm run build，再检查 JS 语法并运行 npm test。
- 最新功能提交 6b34dafcc3596f90451e2069c80ab5c1acd0b36b 对应 CI Run #8 已成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46275778593。每次接手仍必须实时核对最新 HEAD 与最新 Run。
- 当前已有诊断页、手动 API Fetch 探测、开头/近端偏移/1 MiB 远端偏移的单次 1 KiB Range 探测、CENC Go/WASM parser/bridge 原型、浏览器 runtime ping 自检、脱敏报告导出，以及静态白名单构建；每次 Range 点击只请求一个区间，并可累计脱敏结果。接手后重新运行 Go、Node、WASM 构建和 smoke tests。
- 尚无浏览器版 openhongguo SDK adapter、IndexedDB profile store、浏览器 CENC、完整播放器、媒体缓存或端到端播放验证。
- 真实 API CORS、注册 API 可用性、签名请求和移动设备播放仍未知。媒体 Range 已有一个真实浏览器样本通过文件开头区间验证：HTTP 206、Content-Range 与 `bytes=0-1023` 一致，正文 1024 字节可读；此前首轮 403 保留为历史记录。非零偏移和其他剧集仍待验证；详情以 HANDOFF 和验证文档为准。

## 5. 推荐开发顺序

1. 在独立 HTTPS 测试站取得真实浏览器证据：桌面 Chrome API preflight/Fetch 和媒体 Range。
2. 补充 Android Chrome 与 iOS Safari 关键路径结果。
3. 按证据选择架构：
   - API 与媒体都允许跨域读取：继续完整浏览器 SDK + CENC + 播放。
   - API 不允许但媒体允许：优先评估“最小 CF 解析接口 + 浏览器直连视频”。
   - 媒体 CDN 不允许跨域读取：明确纯网页直连限制，评估最小代理或原生客户端，不声称纯直连成功。
4. 浏览器 SDK adapter 先通过单个轻量只读接口端到端测试，再扩展业务。
5. 接入 CENC 后验证 Range、seek、重试、边界块和有界缓冲区。
6. 接入播放器，优先保证普通手机默认路径可靠。
7. 最后实现本地数据与媒体缓存，RAM 和磁盘分别设上限。
8. 实机端到端结果充分后才讨论 Beta 与生产迁移。

## 6. 每次交付的最终回复

最终回复必须包含：本轮完成、改动文件、实际测试命令与结果、最新提交 SHA/链接、CI 状态与链接、浏览器/线上实测状态、未完成事项，以及下一步第一项可执行工作。交接与开发日志必须同步更新。

用户只说“接手本仓库开发”时，不必再问项目目标。涉及生产破坏、生产域名切换或不可逆数据操作时才需要明确授权。
