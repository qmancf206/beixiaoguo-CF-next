# PROTOCOL.md — 客户端直连技术、实施与验收协议

## 1. 北极星目标

把贝小果从旧版 CF 处理上游 API、播放解析、媒体会话和视频字节的模式，逐步转成“CF 负责静态资源交付，浏览器直接处理上游请求与视频”。目标是减少视频中转和 CF 流量依赖，但不预设该目标在所有域名和浏览器上都能实现。

目标链路：

1. Pages/静态站分发 HTML、CSS、JavaScript、SDK WASM 与 CENC WASM。
2. 浏览器本地运行 openhongguo Go/WASM，并通过 Fetch transport 发请求。
3. 匿名设备档案、收藏、播放记录和设置保存在浏览器本地。
4. 浏览器取得播放模型，在本地运行时推导/使用播放所需 CENC 内容密钥。
5. 浏览器向媒体 CDN 发送有界 Range 请求，在本地解密并交给播放器。
6. 本地磁盘缓存有容量、TTL 和淘汰策略；RAM 保持有界，播放优先于预取。
7. 只有真实证据证明某项接口不能从浏览器直连时，才考虑该接口最小服务端回退；不要把“某个 API 需要回退”扩大成“所有媒体都要代理”。

## 2. 必须区分的概念

### 2.1 两条开发线

生产维护仓库 xiaobei206/beixiaoguo-CF 与 Next 重构仓库 xiaobei206/beixiaoguo-CF-next 分离。Pages 和 Workers 是部署组件，不等于两条额外的产品开发线。Next 初始阶段先作为独立静态站验证，不为与旧版对齐而预先增加 Worker。任何生产迁移都必须单独评估并获得用户明确同意。

### 2.2 匿名状态、服务端密钥与内容密钥

- 匿名设备档案是 SDK 协议/运行状态，应保存在本机；它不等同于账号密码或服务端主密钥。
- openhongguo 的 Go 核心有 WASM 接口，支持从 JS 注入 transport 与 profile store；是否能在浏览器完整运行仍需验证 WASM runtime、请求头和响应编码。
- CENC 内容密钥从播放模型推导并在播放时使用，不能写入日志、URL、持久明文存储或报告。
- 旧版 CF 的 BXG_MEDIA_SECRET 与媒体会话 token 封装有关，不是红果 SDK 的主密钥；客户端直连路径不应无理由依赖它。
- 使用这些事实做决定前，必须核对相关仓库当前源码和版本。

### 2.3 逐级成功门槛

以下各项不能混称为“直连成功”：
1. DNS/TLS/连接成功；
2. CORS preflight 通过；
3. JavaScript 可以读取响应正文；
4. SDK 真实请求成功并解析 JSON；
5. 播放模型包含可用媒体源；
6. 浏览器能够读取媒体 Range；
7. CENC 分段解密正确；
8. 播放器支持编码、MIME、音视频轨和 seek；
9. 目标设备能持续播放；
10. 缓存和异常恢复可靠。

## 3. 浏览器安全边界

- 带 x-* 签名头或非简单方法/头的跨域 Fetch 可能触发 OPTIONS preflight。
- 上游必须允许真实 Origin、实际方法和所需请求头；JS 不能强行让服务器授予读取权限。
- Fetch 的 TypeError 不能独立区分 CORS、DNS、TLS、断网、重定向、证书和连接问题。
- mode: no-cors 不可作为绕过方案；opaque response 没有可供 JS 读取的正文/响应头。
- API CORS 与媒体 CDN CORS 必须分别测试。API GET 成功不证明视频 Range 可用；Range 可读也不证明真实 SDK 请求可用。
- 检查 Network 时只保留必要证据，不分享完整媒体 URL、签名 query、Cookie 或设备标识。

## 4. 阶段 0 探测器约束

- 页面加载时不自动请求上游。
- API 探测由用户明确点击触发，只针对两个已知只读 API 路径；不访问注册路径，不使用真实签名凭据。
- 探测使用故意无效的签名占位值以触发真实 preflight。即使响应是 4xx，只要 JS 可读，也可能说明 CORS 已通过，但不代表业务成功。
- 媒体探测由开发者手动触发，可选 `bytes=0-1023`、`bytes=1024-2047` 或远端偏移 `bytes=1048576-1049599`。每次点击只发起一个 1 KiB 请求；用户手动更换 URL 与样本编号，页面累计脱敏结果，不自动批量请求。请求匹配旧版媒体代理的 Accept 并使用 no-referrer，同时展示最终 Host/重定向标志。此配置不模拟浏览器 Origin、IP、User-Agent 或动态签名时效的全部差异。
- 若服务器忽略 Range 返回 200，应取消响应体，避免整集下载。
- CENC Go/WASM 运行时自检仅在用户点击后加载本站静态资源并调用 ping；不得读取真实内容密钥或向上游媒体发请求来伪造 self-test 成功。
- 日志不得显示或持久化完整 URL/query。
- 自动化测试使用 mock，不依赖真实红果可用性。

## 5. 阶段路线和验收门槛

### 阶段 0：直连可行性诊断（当前）
交付诊断页、低风险只读探测、测试说明和真实浏览器结果表。
完成门槛：桌面 Chrome 在独立 HTTPS 来源测完主 API、备用 API 的 preflight/Fetch；使用一条当前有效媒体 URL 测完 1 KiB Range；记录 OPTIONS、状态码、允许 Origin/方法/请求头、正文可读性、Range 与 Content-Range 可见性。失败要依据 Network 判读，不凭一个报错猜。此阶段未完成前不得宣称完整浏览器直连可行。

### 阶段 1：浏览器 SDK adapter
在真实 API CORS 可用的前提下，加载与 SDK 源码版本匹配的 Go WASM 和浏览器 runtime；实现独立 Fetch transport、错误分类、请求取消和超时。不得导入依赖 node:http / node:fs 的 Node 入口。设计 IndexedDB profile store 并验证 load/save/reset；reset 只能由用户明确操作触发。验证浏览器自动 gzip 解压与 SDK Content-Encoding 处理，避免双重解压。先完成单个轻量只读 API 的端到端测试，再扩展业务。测试 WASM 初始化、网络、4xx/5xx、空响应、非法 JSON 和取消。

### 阶段 2：媒体 Range 与 CENC
当前已将既有 progressive MP4 CENC AES-CTR Go parser 与确定性测试引入 Next，并新增 Go/WASM bridge 和浏览器 runtime loader；这只是可复用解密核心的独立原型，尚未接入真实播放模型。下一步先通过远端 Range 和 WASM runtime smoke test，再用确定性 byte fixture 验证 bridge 调用与分段解密。把读取和解密拆成独立模块；按段读取、有界缓冲，不能把整集读进 RAM。测试 Range 起止、长度、块边界、源忽略 Range、短响应和解密失败。内容密钥只在必要内存生命周期内使用。错误区分 CORS、HTTP Range、源站响应、密文格式、偏移与解密。单独核对 Content-Range 等响应头是否通过 CORS 暴露。先通过确定性 byte fixture，再测试真实短片段。

### 阶段 3：播放器
选择前核对目标浏览器对 HTMLVideoElement、MSE、WebCodecs 等 API 的实际支持，不能假设所有平台一样。先做短片段端到端播放，再测 seek、暂停/继续、切集、重试、源切换、断网恢复和后台行为。桌面通过不能代替 Android Chrome 和 iOS Safari。普通手机默认路径优先于高并发预取。

### 阶段 4：本地数据与缓存
匿名档案、收藏、播放记录和设置留在本地，并支持版本迁移/坏数据恢复。结构化数据和大媒体数据可分别评估 IndexedDB、OPFS、Cache Storage；按实际浏览器支持和配额结果选择。RAM 和磁盘上限分开；播放优先于后台预取；换剧后取消旧任务。按预算/TTL/淘汰策略清理媒体，播放记录不随媒体删除。navigator.storage.estimate() 只是估算，持久化也不保证系统永不回收。

### 阶段 5：最小回退与发布评估
仅根据实际结果决定是否回退某个 API。每个回退都需记录受限端点、失败原因、最小输入/输出、是否接触用户标识、限流与失败边界。媒体能直连就继续直连。Next 实验与实机测试充分之后才能讨论生产切换；需要独立验证、回滚方案和用户批准。

## 6. 每轮测试与文档要求

每次迭代运行 npm test，并为新模块增加自动测试；运行相关静态检查/构建；核对 GitHub CI 的对应 SHA 与结论；不能把 CI 成功说成浏览器成功。每个逻辑提交同步更新 HANDOFF-CN.md 和 DEVELOPMENT-LOG-CN.md。架构、部署或实测有变化时，同步更新相应 docs。最终回复区分已完成、待实测、阻塞和下一步。


## 一键综合诊断器（v0.0.5）

- 诊断页提供一个总控按钮，按顺序运行媒体 Range、只读 API 探测、浏览器能力检查和本站 CENC WASM ping，并汇总结果、失败项、跳过项和耗时。
- 媒体 URL 允许每行一条，最多 5 条；默认仅补测 `bytes=1048576-1049599`，避免重复发送已有历史证据的近端区间。全量模式每个 URL 依次测试开头、近端和 1 MiB 远端偏移，最大 15 次请求。
- 所有媒体请求串行、每次最多读取 1 KiB；非 206 响应体取消。任务失败不应跳过其他可独立运行的类别。无 URL 时明确标记媒体 Range 为“跳过”，其余测试仍继续。
- 报告只允许字段白名单；历史 6/6 Range 结果单独列出，不能混进本轮计数。媒体 URL 输入在任务完成后清空，不写入日志、存储、报告或 issue。
- 一键综合诊断不取代目标浏览器 DevTools 取证，也不证明真实 SDK 调用、内容解密、seek 或端到端播放成功。
