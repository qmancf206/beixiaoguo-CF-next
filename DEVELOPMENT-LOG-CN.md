# 开发日志 — 贝小果 Next

## 2026-11-29 — 初始化客户端直连实验仓库
- 新建独立实验仓库，与现有 `beixiaoguo-CF` 生产线路分离。
- 归纳 Android/openhongguo 现有实现：SDK 匿名设备档案存本地；Go SDK 能编译为 WASM；WASM 运行时支持由 JavaScript 注入 transport 与 profile store；Android CENC 解密器按字节区间解密。
- 增加阶段 0 浏览器探测页：用户点击后对两个已知只读 API 路径进行带自定义请求头的 Fetch；用户可粘贴媒体 URL 测试 1 KiB Range。
- 探测页不自动注册/重置匿名设备，不记录完整播放 URL，不下载整集视频。
- GitHub Actions CI #1（提交 `efedcddf5c393eee38026b287e8de18ca8c67d26`）的 `npm test` 已成功，见 [Run #1](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46271167897)。测试覆盖手动触发、目标域名、Range 上限与不持久化 URL 等静态约束，不代表真实浏览器上游请求成功。
- 真实浏览器上游 CORS 与媒体 Range 结果尚未取得；不得宣称直连能力已验证。
- 下一步：独立部署测试页，分别验证 API preflight/Fetch 和视频 Range CORS，再决定全客户端或最小 CF 回退方案。
