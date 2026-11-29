# 测试与部署手册

Cloudflare 控制台创建 Pages / Worker 的逐步流程见 [WORKERS-AND-PAGES-SETUP-CN.md](WORKERS-AND-PAGES-SETUP-CN.md)。

## 1. 测试级别与证明范围

| 级别 | 示例 | 可以证明 | 不能证明 |
|---|---|---|---|
| 源码审查 | 读取 SDK / Fetch / CENC 实现 | 实现路径或接口存在 | 运行正确 |
| Node 自动测试 | npm test | 测试断言的静态/逻辑边界 | 上游可访问、浏览器 CORS、播放 |
| GitHub Actions | CI Run 成功 | CI 环境中测试通过 | 用户网络或真实媒体能播放 |
| localhost 浏览器 | localhost:8080 | 本地 UI 和部分请求行为 | 独立 HTTPS 来源下所有 CORS 行为 |
| 独立 HTTPS 实测 | 独立测试站的 Chrome Network | 指定来源、浏览器、时间下的请求行为 | 所有浏览器/未来时间永久有效 |
| 移动端实测 | Android Chrome / iOS Safari | 指定设备的真实行为 | 其他设备的结果 |
| 生产实测 | 已授权生产版本 | 指定部署版本、域名和时间的行为 | 未测过的下一版本 |

最终回复要报告达到的最高验证级别，不得混写。

## 2. 当前自动测试

环境：
- Node.js 20+；CI 使用 Node 22。
- 当前 package.json 无额外 npm 依赖。
- 测试命令：npm test。构建静态发布目录：npm run build（仅将 index.html 与 assets 白名单文件复制到 dist/）。

本地运行：

    node --version
    npm test

启动静态页面：

    python -m http.server 8080

浏览器打开 http://localhost:8080。localhost 只作为辅助，不是独立 HTTPS 的最终 CORS 证据。

## 3. 独立 HTTPS 测试站的要求

1. 使用独立 Cloudflare Pages 项目或其它独立静态 HTTPS 托管，站点/域名应明确是测试用途。
2. 不把 Next 绑定到现有生产 p.hiu.us.kg，不修改生产 Pages 构建配置/Production branch，不更改 w.hiu.us.kg 的 Worker 路由/生产绑定。
3. 阶段 0 不需要 Worker，先部署静态站即可。
4. 不在构建环境中放入上游私密凭据、用户设备档案或内容密钥。
5. 部署后记录测试域名、Git commit SHA、浏览器版本和时间。不得把含敏感 query 的完整 URL 写入记录。
6. 如果当前工具无法操作用户的 Cloudflare 账号或部署面板，就提供明确操作步骤；不得说自己已经部署。

## 4. 阶段 0：API CORS / preflight

1. 在独立 HTTPS 测试站用桌面 Chrome 打开诊断页面。
2. 打开 DevTools → Network，启用 Preserve log，过滤 fqnovel.com。
3. 手动点击 API 探测。页面使用无效签名占位值，不应获取真实业务内容，也不会执行匿名注册。
4. 分别观察主 API 与备用 API：是否发 OPTIONS、OPTIONS 状态、Access-Control-Allow-Origin、Access-Control-Allow-Methods、Access-Control-Allow-Headers、后续 GET 是否发出、JS 能否读响应、是否出现重定向/TLS/DNS 错误。
5. 只记录必要且非敏感的结果。不要分享含请求签名头、Cookie、完整 query 的 HAR。
6. 单个 Fetch TypeError 不足以认定 CORS。结合 OPTIONS 是否出现、请求阶段和 Network 证据定位。

## 5. 阶段 0：媒体 Range CORS

1. 从开发者本机可信流程获取一条当前有效的上游媒体 URL。签名 URL 可能短时有效，禁止写入 Git、日志、截图公开附件或 GitHub issue。
2. 粘贴到页面媒体探测框，手动发起 Range: bytes=0-1023。
3. 记录 HTTP 状态、读取字节数、Content-Range 是否可读、响应体是否短/空。
4. 只有 JS 能读取正文，才算跨域正文读取成功；仅看到 206 不够。
5. 如果 Range 返回 200，页面必须取消响应体，不能读取整集。
6. 单独核对 Content-Range 等响应头是否经 Access-Control-Expose-Headers 暴露给 JS。
7. 测试后清空输入框。不要导出含签名 URL 的 Network/Console 记录。

## 6. 目标浏览器矩阵

先完成桌面 Chrome，然后至少补 Android Chrome 和 iOS Safari 的关键路径。记录每种浏览器实际结果，不能相互代替。

- 桌面 Chrome：主 API、备用 API、媒体 Range。
- Android Chrome：主 API、备用 API、媒体 Range，随后短片段播放。
- iOS Safari：主 API、备用 API、媒体 Range，随后短片段播放、后台和内存行为。
- 其他目标浏览器另行增加结果记录。

## 7. 后续模块测试

### 浏览器 SDK adapter
WASM 初始化、transport method/headers/body/status、取消和超时、断网、4xx/5xx、空响应、非法 JSON、gzip 只解压一次、IndexedDB load/save/reset、坏档案恢复；不得自动注册或输出 token。

### CENC 与 Range
用不含真实用户秘密的确定性 byte fixture。测首尾字节、块边界、非对齐范围、短响应、源站忽略 Range、206 局部响应；验证明文但不打印真实内容密钥。模拟中断、重试和取消，确保缓冲有上限。

### 播放器与缓存
播放/暂停/继续/seek/切集/换源、首帧超时、断网恢复、页面后台和前台切换、连续播放、低内存、换剧取消旧任务、磁盘不足和数据损坏。测普通手机默认设置下 CPU、RAM、网络与闪存写入量；Android Chrome 和 iOS Safari 分开实测。

## 8. 每轮提交前检查清单

- [ ] 已核对最新 HEAD，未覆盖他人新提交。
- [ ] 已执行相关测试；新增功能有自动测试，缺陷有回归测试。
- [ ] 无完整 URL/query、token、Cookie、设备档案或密钥泄露。
- [ ] 无未授权注册/重置、批量请求或整集下载。
- [ ] HANDOFF-CN.md 与 DEVELOPMENT-LOG-CN.md 同逻辑提交更新。
- [ ] CI 对应提交 SHA 和结论已核验；pending 就标 pending。
- [ ] 未进行的浏览器/线上测试明确标为未测。
- [ ] 未更改生产仓库、生产域名或生产 Worker。
- [ ] 最终回复有提交 SHA、CI 链接、限制与下一步。

## 9. 实测结果记录规范

在 docs/direct-connect-validation.md 追加日期、浏览器/系统、测试项和观察到的事实。不要写入完整媒体 URL、签名 query、Cookie、设备身份或内容密钥。

合格例子：“2026-11-30，桌面 Chrome，独立测试域名；主 API OPTIONS 返回 403，Network 未发出 GET；预检失败，允许头的具体缺项待确认。”

不合格例子：“CORS 不行”“整个直连已成功”“CI 绿了，所以播放正常”。
