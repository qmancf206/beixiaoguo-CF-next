# 贝小果 Next 交接文档

## 当前状态
- 仓库：`xiaobei206/beixiaoguo-CF-next`
- 分支：`main`
- 阶段：阶段 0 — 浏览器直连可行性验证。
- 当前版本：实验脚手架；不是现有贝小果 CF 的生产版本。
- 已确认：安卓客户端使用 openhongguo SDK 直接处理匿名请求；SDK 的 Go 核心也有 WASM 构建和可注入的 JS transport/profile store。
- 尚未确认：浏览器是否能对真实红果 API 完成签名请求的 CORS preflight；视频 CDN 是否允许浏览器读取 Range 响应。
- 尚未完成：浏览器 SDK 运行时、IndexedDB 设备档案、客户端 CENC、磁盘缓存和播放器集成。
- 不得把当前探测页面说成已经直连播放成功。

## 初始仓库内容
- `index.html`、`assets/probe.js`、`assets/style.css`：手动触发的 API Fetch/CORS 和媒体 Range 探测页面。
- `docs/architecture.md`：分阶段架构。
- `docs/direct-connect-validation.md`：实测步骤和结果记录。
- `AGENTS.md`、`PROTOCOL.md`：开发规则。

## 本轮改动与验收
- 首次初始化项目，并添加阶段 0 探测页与 Node 静态测试。
- 自动探测不注册或重置匿名设备；媒体 URL 不写日志/存储。
- GitHub Actions CI：实现提交 `efedcddf5c393eee38026b287e8de18ca8c67d26` 的 `npm test` 已通过（[Run #1](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46271167897)）。该测试是 Node 静态安全边界测试，不是浏览器网络测试。
- 真实浏览器：待在实际 HTTPS 域名、桌面 Chrome、Android Chrome 和 iOS Safari 上测试。
- 生产部署：未进行；没有修改现有生产仓库或域名。

## 下一步第一动作
1. 将此仓库静态部署到独立的临时测试域名，不能覆盖现有 `p.hiu.us.kg` 生产站。
2. 在目标手机/电脑上打开该域名，点击“测试匿名 API 的浏览器 Fetch”，记录每个域名结果。
3. 从开发者工具或可信的本地测试流程中取得一条当前有效的上游媒体 URL，粘贴进 Range 探测器；仅验证 1 KiB 范围，禁止将完整 URL 放进交接文档。
4. 把实测结果（浏览器/系统、测试时间、状态、是否读取到正文、失败提示）回填至 `docs/direct-connect-validation.md`。
5. 根据结果决定：优先开发浏览器端 openhongguo WASM，还是先采用“CF 只解析播放地址 + 浏览器直连视频”的混合路径。
