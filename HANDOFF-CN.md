# 贝小果 Next 当前交接状态

## 当前版本：v0.0.6 — 匿名浏览器客户端主线

本次方向纠正已进入代码，不再把 v0.0.5 手工媒体/API 诊断器作为主产品。页面现在是贝小果客户端入口，直接集成 openhongguo Go SDK v0.4.1 的 WebAssembly bridge。

### 代码实现

- cmd/openhongguo-wasm：浏览器 WASM bridge，提供 discover、search、getSeries、listEpisodes、resolvePlayback、searchCues 和显式 resetDevice。
- assets/openhongguo-runtime.js：浏览器 Fetch transport、响应大小限制、处理 Fetch 解压后的响应头、IndexedDB 本地匿名档案。
- assets/local-data.js：本机收藏和最近观看记录，不储存播放 URL 或内容密钥。
- assets/clear-key.js：非加密媒体直接播放；受保护媒体尝试浏览器 EME ClearKey 临时会话。
- index.html / assets/app.js：推荐、搜索、本地书架、作品详情、分集和播放器入口。
- 版本由 0.0.5 更新为 0.0.6；静态构建白名单不再包含旧诊断页 JS/CSS，移除旧诊断页和 Range 诊断测试入口。

### 重要边界与待验证项

- 客户端初始化不发送业务请求；用户主动加载推荐/搜索时，SDK 才会执行上游匿名读取，并且首次真实读取可能注册上游匿名设备。
- 浏览器无法脚本手动设置 Cookie，也无法读取 Set-Cookie；transport 使用 credentials: include。本地保存的匿名档案会在无可见 ttreq 时写入内部 sentinel，避免每次调用都重新注册；这不是对跨站 Cookie 一定可用的承诺。若上游要求未能存取的票据，真实浏览器测试会明确暴露失败。
- CORS、跨站 Cookie、真实匿名响应、媒体 codec、EME 和播放连续性尚不能在静态源码中证明。
- 本次未部署 Pages，也未接触生产仓库 xiaobei206/beixiaoguo-CF、生产域名、route 或绑定。
- Ctrl+F5 通常只强制重新获取页面资源，并不会自动清掉 localStorage/IndexedDB；要删除本地记录需清站点数据或使用应用内清空功能。

### 自动化

CI 第一轮的 Go vet/test 通过但 SDK WASM 构建缺少 go.sum，已在 WASM 构建前增加 go mod tidy；第二轮 CI 的 Go 检查、构建、SDK/CENC WASM smoke test 全部通过，Node 测试仅有一条 IndexedDB 注入式实现的断言路径写错，已修正并等待第三轮 CI：Go vet/test、静态构建、openhongguo SDK WASM 构建与 bridge smoke test、CENC WASM 构建与 smoke test、JS 语法检查及 Node 测试。只有实际取得 GitHub Actions 结果后才能更新为“通过”。

### 下一步

查看本次提交后的 CI，再将整个实现部署到独立 HTTPS 测试站做一次真实端到端验证：推荐或搜索 → 详情 → 分集 → 播放模型 → CDN 媒体 → CENC/EME 播放。一次记录具体失败阶段与浏览器证据，再集中修复；不再要求用户逐个输入媒体 URL。
