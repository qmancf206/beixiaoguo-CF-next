# AGENTS.md — Next 仓库强制开发规则

本文件是项目执行规则，不是建议清单。以用户最新明确要求、仓库当前源码、真实日志和测试为准。

## 当前实现基线：v0.1.63

- 受保护 CENC 视频默认走 Route B 连续双轨 MSE，CF 兼容模式保留为手动备选；升级旧设置时迁移默认模式，但保留用户的预取/预加载数量。CI 不代表目标浏览器的画面、声音、长暂停恢复和跨 GOP seek 已验收。
- Route B 的 GOP 展示时间窗必须由该 GOP 自有样本的 min PTS / max(PTS+duration) 计算；不得使用下一 GOP IDR PTS 作为当前 GOP 结束。已追加 GOP 若仍未覆盖目标区间，必须按 generation 判断是否允许重试；同一 generation 不得无界重复 append，且必须记录双轨 ranges。lease 以服务端媒体 expiresAt 为上限并在恢复前台时续租。
- CENC fMP4 的 track 索引缓存于 Layout；明文 sample payload 只在一次 GOP 构造期间存在，并在输出 fragment 后清零。WASM fMP4 二进制采用 Uint8Array 返回，避免 JSON/Base64 中间放大。
- DEBUG 诊断必须 opt-in、默认关闭；关停时本地 debugWrite 不新增日志，前端不发送 X-BXG-Debug，服务端不记录/返回该请求的 DEBUG trace。启用开关放在播放设置中，并同步控制主界面与播放器 DEBUG 入口。
- 受保护媒体预热通过 waitUntil 后台执行并发度 1；静态资源使用版本参数配合 HTML no-cache。修改源文件后必须同步 direct bundle 与 Route B 镜像并运行完整 npm test。
- 每轮都应记录 Node/Go/WASM 测试、Pages/Workers smoke 与真实浏览器验收的不同证据；除用户明确要求外不发布 Release，也不部署生产 CF。

## 1. 产品目标与连接等级

Next 是匿名浏览器客户端的直连分级实验线。必须保留完整 CF 版应用，并在同一测试站提供两种可切换模式：

- 混合兼容模式：CF Pages Functions/Worker 发起匿名 API/设备注册调用；普通非受保护媒体尽量由用户浏览器直连；CENC 受保护媒体使用 CF Range 解密。
- 混合路线 A：同样由 CF 处理 API/播放模型，但受保护媒体正文由浏览器原生 EME ClearKey 直连上游；显式选择，失败不静默回退。
- 全直连实验：浏览器本地运行 openhongguo Go/WASM SDK，直接访问匿名设备注册、内容 API 和媒体 CDN，浏览器本地尝试 EME ClearKey；独立 DEBUG 必须保留。
- 路线 B（浏览器本地 Range/WASM CENC）与路线 A 分开评估：完整产品化前要明确 A 的可复现结论，但若 A 被浏览器 EME/编码协商明确阻塞，可经用户/技术评审推进一个范围受限、可回滚的 B 原型；不必为了满足顺序而无限修 A。B 不得用整段 Blob 下载冒充 Range 直连，也不得把现有 CENC WASM ping 当成真实解密播放成功。
- 主页 DEBUG 一键进入全直连；全直连页 DEBUG 一键返回混合模式。不得为了省事把全直连失败藏在自动回退后面；两种模式必须可分别观察、比较。

本站不设账号、不要求密码、不维护持久用户数据库。收藏/观看历史和直连 SDK 匿名档案保存在本机浏览器。混合模式的 CF 运行实例只可在内存里保留执行请求所需的暂态 SDK 状态，不写 KV、D1 或其他持久用户库。

## 2. 每轮开始前必须核验

1. 阅读 START-HERE-CN.md、本文、PROTOCOL.md、HANDOFF-CN.md、DEVELOPMENT-LOG-CN.md；涉及 A/B 播放路线决策时同时阅读 docs/AI-STUDIO-REVIEW-CN.md、docs/architecture.md 与 docs/direct-connect-validation.md。
2. 核对 Next main SHA、当前文件、CI 状态与可见的 PR/分支。
3. 读取生产维护仓库 xiaobei206/beixiaoguo-CF 当前 SHA作为只读参考；除用户明确授权外绝不写生产仓库。
4. 将源码确认、Mock/Node/Go 测试、GitHub CI、浏览器实测、独立测试站部署和生产部署分开记录。
5. 用户已经要求继续开发时，直接执行可做部分，不重复问已明确的问题，也不只交付计划。

## 3. 双仓库与部署边界

- Next：xiaobei206/beixiaoguo-CF-next，开发/实验主线为 main。
- 维护/生产参考：xiaobei206/beixiaoguo-CF。
- 未经用户明确授权，不提交或部署生产仓库，不更改生产域名、Pages 绑定、Worker route、DNS 或正式用户流量。
- Next 真实测试必须用独立 HTTPS 测试站与独立 Secret/环境。GitHub 提交、CI、fork 同步、Cloudflare Build 和实际运行的部署是不同证据。

## 4. 网络与 DEBUG

- 混合模式保留已有 API、图片、播放会话、媒体 Range、CENC 解密、前端 DEBUG 与边缘 trace。
- 全直连 DEBUG 必须记录阶段化证据：WASM 初始化、IndexedDB profile load/save、真实 SDK 方法调用、请求方法/host/path/query key 名、请求头名称和 body 字节数、响应状态/内容类型/Content-Range/CORS 头/CF-Ray（仅浏览器可读的字段）、耗时、原始 Fetch 错误名与 message、JS 异常、媒体 networkState/readyState/视频尺寸/错误码。
- 混合路线 A 的 EME configured 不得被称为“播放已就绪”；必须区分 encrypted initData 与 loadedmetadata media-opened。媒体错误 4 后的 Range/CORS probe 只能做单字节请求、响应头后取消正文，不得记录签名 URL。
- 对浏览器 Fetch 不可读的响应不能伪造状态或响应头。单次 TypeError: Failed to fetch 可能来自 CORS/OPTIONS/TLS/DNS/网络，不得仅凭它断定根因。
- 诊断日志不写完整签名 URL、Cookie 值、签名头、匿名设备档案、设备 token 或内容密钥；记录 host/path、query 参数名与错误文本即可。
- 页面初始加载不能偷偷触发设备注册/重置/轮换。用户点击“加载推荐”或搜索后，允许真实 SDK 执行当前操作所需的匿名协议初始化；绝不能在失败时自动换设备或重置档案。
- 不用 mode: no-cors，不伪造 Host，不关闭浏览器安全检查。

## 5. 实现与测试

- 先检查现有实现和真实上游 SDK，再小步提交；不重复造一套签名/设备协议。
- 一组相关代码、测试、配置及 HANDOFF/DEVELOPMENT-LOG 更新为同一逻辑提交。每轮直接沿 main，不堆用完即弃的分支。
- 运行完整 npm test，验证 Pages Functions bundle、Pages WASM smoke、Workers dry-run 与 Workers runtime smoke。新增客户端传输行为要写可复现的单元/回归测试。
- 测试失败后修复并重新跑完整 CI，不能为通过而删除有效断言。
- 新版本时同步 VERSION、package.json、API VERSION、前端 APP_VERSION、所有 HTML 资源缓存参数和文档。

## 6. 必须交接

每次有意义的代码、依赖、配置或版本变更后更新 HANDOFF-CN.md 和 DEVELOPMENT-LOG-CN.md。交接至少写清问题原始证据、已证实事实与未证实假设、仓库/提交 SHA、测试与 CI 链接、真实部署是否已确认、待办和下一步第一动作。
