# 开发日志 — 贝小果 Next

> 采用追加式日志。新条目放在最前面；不删除或覆盖历史事实。每一条都区分自动化测试与真实浏览器实测。

## 2026-11-29 — 统一架构和真实网络验证文档

- 文档统一前 main HEAD 为 3e3df6409ae247b7b8ea236e1eb992e9827dfd42；该提交 CI Run #4 已成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46272367127。
- 重新整理 docs/architecture.md 与 docs/direct-connect-validation.md，使两者与 START-HERE-CN.md、AGENTS.md、PROTOCOL.md、docs/PROJECT-BOUNDARIES-CN.md 和 docs/TEST-AND-DEPLOY-CN.md 对齐。
- 明确阶段 0 只代表网络探测；逐级区分 preflight、Fetch 正文可读、SDK 请求、媒体 Range、CENC、播放器和真实设备播放。
- 补充探测结果矩阵与判读规则，避免将 TypeError 直接认定为 CORS、将 HTTP 206 误认定为正文可读、将 CI 绿灯误认定为真实播放通过。
- 本次提交会触发新一轮 CI；最终要重新检查新 HEAD 的 CI 结果。
- 浏览器真实实测仍未取得：API preflight、备用 API、媒体 Range CORS、SDK/CENC 和实机播放均未验证。
- 下一步：独立 HTTPS 测试站桌面 Chrome 探测 API 与 Range，再根据真实证据决定完整直连或最小 API 回退。

## 2026-11-29 — 无缝接手文档与开发边界补齐

- 本轮开始前核对 main HEAD 为 63b30e6ae324863bb7c7ededdb6eca0fa318e7b3；提交前应重新核对当前 HEAD。
- 最近一次 CI 当时是 Run #3，结论 success：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46271219428。
- 新增 START-HERE-CN.md：用户只需说“接手 https://github.com/xiaobei206/beixiaoguo-CF-next 开发”，GPT 就应读仓库、核对当前状态并接手，不让用户重新介绍项目。
- 更新 README、AGENTS、PROTOCOL、HANDOFF，并新增两条开发线边界与测试/部署手册。
- 明确生产维护线是 xiaobei206/beixiaoguo-CF，Next 是 xiaobei206/beixiaoguo-CF-next；Pages/Workers 属于部署组件，不是额外的独立产品线。Next 先作为独立静态站验证。
- 补齐阶段 0 至阶段 5 的目标/验收门槛、证据等级、隐私与安全规则、部署隔离要求和每轮交接纪律。
- 当时真实浏览器结果均未知：主 API preflight、备用 API、媒体 Range CORS、客户端 SDK、CENC、播放器和实机验证未完成。

## 2026-11-29 — 初始化客户端直连实验仓库

- 新建独立实验仓库，与现有 beixiaoguo-CF 生产线路分离。
- 归纳 Android/openhongguo 的实现参考：SDK 匿名设备档案保存在本地；Go SDK 有 WASM 构建；桥接运行时支持 JS 注入 transport 与 profile store；Android CENC 可按字节区间解密。
- 增加阶段 0 探测页：用户点击后探测两个只读 API 路径；用户可手动粘贴媒体 URL 测试 1 KiB Range。
- 探测页不自动注册/重置匿名设备、不记录完整播放 URL、不下载整集视频。
- CI #1（提交 efedcddf5c393eee38026b287e8de18ca8c67d26）的 npm test 成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46271167897。
- 后续 CI #2、#3 也以 success 结束；链接见前面的迭代记录。
- 真实浏览器上游 CORS 和媒体 Range 结果尚未取得；不得宣称直连能力已验证。
