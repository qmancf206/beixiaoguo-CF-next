# 新对话接手入口：贝小果 Next

新对话接手前，必须以 GitHub 当前状态为准，直接读取源码并继续实现，不要让用户重复介绍项目，也不要只给建议。

## 项目定位

xiaobei206/beixiaoguo-CF-next 是匿名浏览器客户端重构线，不是服务端用户产品。页面、JavaScript 和 Go/WASM 由独立静态站交付；浏览器本地运行 openhongguo 匿名 SDK，读取内容与播放模型，直接访问媒体源。收藏、观看记录和 SDK 匿名设备状态均留在用户浏览器，不创建本站账号或自建用户数据库。

生产仓库 xiaobei206/beixiaoguo-CF、现有域名、Pages 和 Worker route 未经用户明确授权绝不修改。

## 当前状态

v0.0.6 已把主页面从旧的手工诊断器转成实际客户端入口，接入上游 openhongguo Go SDK v0.4.1。已有匿名推荐/搜索/详情/分集/播放模型调用桥、本地 IndexedDB 档案、localStorage 收藏历史、直接媒体播放与 EME ClearKey 尝试。自动化通过不能替代真实浏览器上游请求/媒体播放验证。

## 每轮强制动作

1. 检查 main 最新 SHA、PR/分支状态、CI 工作流和实际文件树。
2. 阅读本文件、AGENTS.md、PROTOCOL.md、HANDOFF-CN.md、DEVELOPMENT-LOG-CN.md、docs/PROJECT-BOUNDARIES-CN.md、docs/architecture.md 与 docs/direct-connect-validation.md。
3. 核对 openhongguo 当前源码和版本，再开发签名、匿名档案、媒体请求与 CENC 相关代码。
4. 尽量一次完成一组相关实现，补齐单元测试、构建和交接文档；不要每做一小步就要求用户来回测试。
5. CI、真实浏览器、独立测试站部署、生产部署是不同证据，不能混为一谈。

## v0.0.6 核心文件

- cmd/openhongguo-wasm/：浏览器 SDK 的 Go/WASM bridge。
- assets/openhongguo-runtime.js：Fetch transport、IndexedDB 匿名档案与 WASM 初始化。
- assets/local-data.js：本地收藏/历史。
- assets/clear-key.js：原生视频与临时 ClearKey 路径。
- assets/cenc-runtime.js、cmd/cenc-wasm/：既有 CENC WASM 原型。

## 下一步

查看最新 CI 和当前浏览器实际表现。优先把真实匿名 API 请求的 CORS、浏览器 Cookie、播放模型、媒体编码与 CENC 解密问题分层验证；针对真实证据修复整个链路。若出现 API 跨域失败，不可凭一次 Fetch TypeError 就认定所有 API 或媒体都必须经 Worker。不要再次将手工粘贴媒体 URL 的诊断页作为产品主流程。
