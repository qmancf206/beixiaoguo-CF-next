# 贝小果 Next 当前交接状态

## 当前阶段：v0.1.26 — CF 完整基线 + 可切换全直连实验

用户明确要求 Next 仍以“用户直连”为初衷，但需要比较不同程度的直连，不应因为全直连失败就放弃完整功能。当前实现把两种链路放在同一个 Next 测试站：

- 主页混合模式：迁入维护仓库的完整主页/API/DEBUG/图片/播放/CENC Range 解密链路。
- 全直连实验：/direct.html 由浏览器运行 Go/WASM 的 openhongguo SDK；浏览器直接触发匿名设备注册和内容请求，并直接把媒体源交给本地播放器。

主页 DEBUG 里可以一键进全直连实验；全直连 DEBUG 里可切回混合模式。

## 原始问题与证据

用户在上一版 v0.0.6 点击“加载推荐”后看到：

openhongguo: transport failure: https://log5-applog-lq.fqnovel.com/service/2/device_register/

这证明失败发生在 SDK 首次匿名读取所需的设备注册传输阶段，尚未进入推荐结果处理。旧桥接层把具体 Fetch 异常压成通用 transport failure。底层根因尚未由浏览器 Network/新 DEBUG 证实；可能是浏览器 CORS/OPTIONS 预检、TLS、DNS 或网络错误，不能仅凭通用错误断言哪一种。

## v0.1.26 已迁入的 CF 功能

- 发现、排行榜、新剧、热搜、搜索、我的收藏、详情、分集、倍速、上下滑切集、连播和预加载。
- Pages Functions 和 Workers 共用的匿名 API handler、openhongguo SDK/WASM 构建、边缘 runtime diagnostics。
- 前端 DEBUG 与边缘每请求 trace、请求会话日志、诊断包及复制当前集上游测试地址。
- 图片受限代理、HEIC/HEIF 客户端回退。
- CENC 加密媒体会话、Range 解析、边缘渐进 AES-CTR 解密与媒体边缘缓存。
- 生产版的 Pages/Workers 配置与本地 smoke 测试迁到 Next，并把 Worker 名称改成 beixiaoguo-cf-next / beixiaoguo-cf-next-worker。

迁移参考源是维护仓库 xiaobei206/beixiaoguo-CF 的 main SHA 4cc804372eaceb9187b890a3f5bffcd9db11de6b。生产仓库只读，未修改其代码、正式域名或配置。

## 全直连 DEBUG

assets/openhongguo-runtime.js 在请求阶段发出本地诊断事件：
- transport.request：方法、host/path、query 参数名、请求头名、body 字节数、凭据模式。
- transport.response：状态码、耗时，以及浏览器实际暴露的 Content-Type/Length/Range、Accept-Ranges、Access-Control-Allow-*、Vary、Server、CF-Ray 等响应头。
- transport.error：目标、耗时、错误名、原始错误文本和有限原因提示。
- IndexedDB profile load/save，SDK 初始化与调用阶段，JS uncaught/unhandled rejection，媒体 load/playing/waiting/stalled/error/encrypted 状态。

日志不伪造浏览器不可见的 HTTP 预检结果，不记录 Cookie 值、签名头、完整签名 URL 或内容密钥。

## 自动化/CI

首轮 CI Run #46336425079 在 Static checks and SDK smoke test 失败：Go/SDK/WASM 构建与资源生成均成功，失败原因为检查器先引用 VERSION 变量后声明，以及 Worker 名称断言未更新为 Next 专属名称。已在本轮修正，最新修复提交的完整 CI 仍待结果确认。目标检查：npm test（包含构建与 Node 测试）、Pages Functions bundle 和 WASM runtime smoke、Workers dry-run 和 Workers runtime smoke。测试通过不能证明真实上游 CORS、媒体 Range、EME/CENC 播放成功。

## 部署状态

- Next 代码提交：待本轮 commit 创建后回填。
- Next GitHub Actions：待本轮结果回填。
- 独立 HTTPS 测试站：尚未部署/实测确认。
- 生产维护仓库 xiaobei206/beixiaoguo-CF、生产 Pages、域名与 Worker route：本轮未修改。
- 生产 fork/线上实际 Worker 版本：不作为本轮验收目标，也未声称已更新。

## 下一步第一动作

先核验本轮完整 CI。随后只把 Next 部署到独立 HTTPS 测试站，分别测试混合模式和全直连模式的相同动作（推荐 → 详情/分集 → 播放模型 → 媒体 → CENC/Range），用 DEBUG 包比较失败阶段。生产切换必须另获用户明确授权。
