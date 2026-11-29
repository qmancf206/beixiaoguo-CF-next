# 开发日志 — 贝小果 Next

> 采用追加式日志。新条目放在最前面；不要覆盖或删除历史事实。每一条都区分自动化测试与真实浏览器实测。

## 2026-11-29 — 无缝接手文档与开发边界补齐

- 本次核对文档更新前 main HEAD 为 63b30e6ae324863bb7c7ededdb6eca0fa318e7b3；本次文档提交会产生新的 SHA，下一次会话必须实时核对 HEAD。
- 最近核对的 CI 是 Run #3，对更新前 HEAD 结论 success：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46271219428。该工作流只运行 npm test，不验证真实浏览器 CORS 或真实播放。
- 新增 START-HERE-CN.md：用户只需说“接手 https://github.com/xiaobei206/beixiaoguo-CF-next 开发”，GPT 就应读仓库、核对当前状态并接手，不让用户重新介绍项目。
- 更新 README、AGENTS、PROTOCOL、HANDOFF 和架构/验证文档；新增两条开发线边界与测试/部署手册。
- 明确生产维护线是 xiaobei206/beixiaoguo-CF，Next 是 xiaobei206/beixiaoguo-CF-next；Pages/Workers 属于部署组件，不是额外的独立产品线。Next 先作为独立静态站验证。
- 补齐阶段 0 至阶段 5 的目标/验收门槛、证据层级、隐私安全规则、测试/部署隔离规则和每轮交接纪律。
- 本次文档更新前真实浏览器结果仍为未知：主 API preflight、备用 API、媒体 Range CORS、客户端 SDK、CENC、播放器和实机验证均未完成。
- 下一步优先项：独立 HTTPS 测试站完成桌面 Chrome API + Range 探测，记录不含敏感 URL 的结果，再根据真实证据选择纯直连或最小混合回退。

## 2026-11-29 — 初始化客户端直连实验仓库

- 新建独立实验仓库，与现有 beixiaoguo-CF 生产线路分离。
- 归纳 Android/openhongguo 的现有实现：SDK 匿名设备档案保存在本地；Go SDK 有 WASM 构建；WASM 运行时支持从 JS 注入 transport 与 profile store；Android CENC 解密可按字节区间执行。
- 增加阶段 0 浏览器探测页：用户点击后探测两个只读 API 路径；用户可手动粘贴媒体 URL 测试 1 KiB Range。
- 探测页不自动注册/重置匿名设备，不记录完整播放 URL，不下载整集视频。
- CI #1（提交 efedcddf5c393eee38026b287e8de18ca8c67d26）的 npm test 成功：https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46271167897。测试只覆盖静态安全边界。
- 后续文档更新 CI #2、#3 也以 success 结束；最新可核验 Run 链接见上方。
- 真实浏览器上游 CORS 和媒体 Range 结果尚未取得；不得宣称直连能力已验证。
