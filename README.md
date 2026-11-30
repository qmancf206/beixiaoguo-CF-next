# 贝小果 Next：匿名客户端直连分级实验

贝小果 Next 是匿名浏览器客户端实验线，目标是比较不同程度的用户直连，在保持产品可用性的同时，找到可行的直连路径。

## 当前版本 v0.1.29

| 模式 | 匿名 API / 设备注册 | 普通媒体 | CENC 受保护媒体 |
|---|---|---|---|
| 混合模式（主页默认） | Cloudflare Pages Functions / Worker | 尽量由浏览器直接访问媒体 CDN | Cloudflare 边缘 Range 解密后播放 |
| 全直连实验（/direct.html） | 浏览器 Go/WASM SDK 直接请求上游 | 浏览器直接播放 | 浏览器本地尝试 EME ClearKey |

主页保留完整的 CF 功能：发现、排行榜、新剧、热搜、收藏、搜索、详情、分集、倍速/连播、图片兼容、播放及 CENC 按需 Range 解密。

**当前诊断措施：**
- 浏览器隐藏视频预加载为 0。
- CF 端多集解析预取为 0；服务端 `/api/v1/prefetch` 也 fail-closed，POST 返回 `410 PREFETCH_DISABLED`，其他方法返回 405。旧页面或外部调用不能再触发多集解析与整段媒体缓存预热。
- 单集 `/api/v1/play/:episodeId`、CENC 媒体会话、按需 Range 解密和媒体缓存读取保留。媒体整段缓存预热的实现代码保留，但当前诊断路由不再调用它。
- 全直连 DEBUG 增加 Fetch 凭据对照：默认 `include`，可切换 `omit` 并重试推荐；错误提示与诊断包记录实际模式。它只用于判断跨域 Cookie 凭据是否构成额外限制。

## 全直连的浏览器边界

openhongguo 设备注册请求使用二进制 Content-Type 和自定义协议头，会触发浏览器 CORS OPTIONS 预检。这些协议字段不能随意删除。即使切换 `omit`，OPTIONS 预检仍然存在；浏览器必须获得上游对页面 Origin、POST 方法和请求头的许可。若使用 `include`，上游还须返回精确匹配的 `Access-Control-Allow-Origin` 和 `Access-Control-Allow-Credentials: true`。

因此，`TypeError: Failed to fetch` 不能仅凭前端日志断定为 CORS。应在 DevTools Network 核对 OPTIONS 是否发出、状态码、Allow-Origin/Methods/Headers，以及 DNS、TLS 和连接阶段。本站不会使用 `no-cors`，也不会静默回退 CF 并把它描述成全直连成功。

## DEBUG 能看什么

混合模式 DEBUG 采集前端 API/媒体错误、Cloudflare 请求 trace、上游请求/响应阶段、Go/WASM 运行状态、图片加载、播放器状态、CENC/Range 解密和会话错误；提供完整诊断包以及复制当前集上游测试地址。

全直连 DEBUG 记录 Fetch 请求方法、目标 host/path、query 参数名称、请求头名称、请求/响应耗时、credentials 模式、浏览器原始错误名与信息、浏览器实际暴露的 CORS/Range/Content-Type 响应头、IndexedDB 匿名档案状态、WASM 与 EME/媒体状态。WASM SDK 的外层错误现在也会附带底层 Fetch transport 错误文本（若该次调用产生了 transport error）。浏览器未暴露的预检响应不会被伪造。

## 匿名与本地数据

本站无账号登录、无自建用户数据库。收藏和观看历史保存在浏览器 localStorage；全直连 SDK 匿名设备档案在 IndexedDB。混合模式为复用 SDK，CF 运行实例会暂存运行所需的内存状态，不写 KV、D1 或持久用户数据库。

进入全直连实验页面时，页面会自动尝试加载推荐；真实 SDK 可能按上游协议注册匿名设备，这不是本站账号注册。自动尝试失败时，DEBUG 会保留请求阶段与失败依据；不会无限自动重试或通过 CF 静默回退。

## 构建与证据边界

v0.1.29 GitHub Actions Run #41（commit `ec70c23410d69a2b42fa325a6aeab98a9f9461cd`）已通过 Linux build-and-smoke 与 Windows npm test；其中包含静态检查、SDK/WASM 测试、Pages Functions bundle/runtime smoke、Workers bundle/runtime smoke，以及两个运行时对 `/api/v1/prefetch` 返回 410 的断言。见 [GitHub Actions Run #41](https://github.com/xiaobei206/beixiaoguo-CF-next/actions/runs/46355286858)。

**CI 通过不代表独立 Pages 测试站已部署，也不代表真实浏览器的设备注册 CORS、媒体请求或视频播放已通过。** 测试站必须另行核对实际部署版本，再进行真实浏览器验收。

生产仓库 `xiaobei206/beixiaoguo-CF`、生产域名、Pages 绑定及 Worker route 未经用户明确授权绝不修改。本轮只修改 `beixiaoguo-CF-next`。

接手时先阅读 START-HERE-CN.md、AGENTS.md、PROTOCOL.md、HANDOFF-CN.md 和 DEVELOPMENT-LOG-CN.md。
