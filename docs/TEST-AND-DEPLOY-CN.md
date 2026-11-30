# 测试与部署手册

## 1. 当前连接模式

- 混合模式：主页使用同站 Cloudflare API 处理匿名 API/设备注册，普通媒体尽量由浏览器直连，CENC 受保护媒体用边缘 Range 解密。它是完整功能基线。
- 全直连试验：主页 DEBUG 一键进入 /direct.html；浏览器本地 Go/WASM SDK 直接请求匿名注册、API 和媒体 CDN。该模式不会悄悄回退到混合模式，失败阶段会留在本页 DEBUG 中。
- 两种模式都没有登录或本站持久用户数据库。收藏、历史和全直连 SDK profile 保存在用户浏览器；混合模式临时 SDK/profile 留在 CF isolate 内存。

## 2. 自动化测试

环境由 CI 提供：Node 22、Go 1.27.4、wrangler 4.168.0。测试命令为：

    npm test

npm 的 pretest 会构建当前 openhongguo 源码产物、浏览器直连 WASM、HEIC 客户端解码器和页面模块；测试包括静态回归、媒体会话、源地址诊断、图片代理、SDK smoke、浏览器 transport DEBUG 契约等。GitHub Actions 还会独立构建 Pages Functions，启动本地 Pages runtime smoke，进行 Workers dry-run，并启动本地 Workers runtime smoke。

测试只证明 CI 覆盖的路径，不代表真实上游注册/API/CORS/媒体可以访问。

## 3. 独立 HTTPS Next 测试站

1. 使用 xiaobei206/beixiaoguo-CF-next 创建全新的 Cloudflare Pages 项目，Production branch 选择 main。
2. Build command 设为 npm run build，Build output directory 设为 public；兼容配置读取仓库 wrangler.jsonc。
3. 若要验证 CENC 保护媒体，在该测试 Pages 项目配置独立的 BXG_MEDIA_SECRET（至少 32 个字符）。不要把 Secret 写到 Git、诊断包或源码。Pages 与独立 Worker 的 Secret 不会自动共享。
4. 使用独立测试域名/预览域名，不绑定生产 p.hiu.us.kg，不修改生产 Pages 构建配置或 w.hiu.us.kg 的 Worker 路由。
5. 部署完成后确认主页页脚/DEBUG 版本为 0.1.26，并记录该部署的 commit SHA、域名和时间。
6. 混合模式完成基本功能验证后，再从 DEBUG 进入全直连试验。全直连失败时从 transport.error 开始查看真实阶段，不要先改 production route 或部署 fork。

## 4. 部署状态纪律

GitHub main commit、GitHub Actions、Cloudflare build、独立测试站部署和真实生产部署是不同状态。任何一步都不能替代下一步的证据。除非取得真实 URL/health/版本和请求结果，不得声称“线上已可用”或“问题已修好”。

生产维护仓库、正式域名、Pages 项目、Worker route 与用户流量未经用户明确授权不得修改。
