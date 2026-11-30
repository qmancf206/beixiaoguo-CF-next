# PROTOCOL.md — 匿名浏览器客户端实现与验收协议

## 1. 产品原则

贝小果 Next 是匿名的浏览器客户端：不要求用户登录、不创建本站账号、不维护本站用户数据库。收藏、播放历史与 SDK 匿名设备档案保存在浏览器本地。清除站点数据可以清掉这些状态。不要把主要操作设计成手工粘贴播放 URL 或导出诊断报告。

静态站负责分发 HTML、CSS、JS 和 WASM。浏览器运行 openhongguo Go SDK，读取匿名目录/搜索/详情/分集/播放模型，再直接访问上游媒体源。只有真实证据证明某个具体 API 无法被浏览器读取时，才评估该 API 的最小回退；不能由此推断媒体也必须代理。

## 2. 匿名协议状态

- sdk.NewClient 初始化本身不发送请求；首次实际读取可能会向上游注册匿名设备。
- SDK 的设备标识、上游分配的 device_id/install_id 与可能存在的匿名票据存于 IndexedDB，仅供浏览器端后续请求复用，不上传到贝小果自己的后端。
- 本项目显式关闭 SDK 自动更换设备，避免错误重试时自动更换匿名设备。只有以后增加用户明确触发的重置操作，才可以调用 SDK 的 resetDevice。
- 浏览器 Fetch 不能手动设置 Cookie 请求头，也不能读取未被暴露的 Set-Cookie。transport 依赖浏览器自有 cookie jar，并将响应体按 Fetch 实际提供的已解压内容交给 SDK。
- 跨站 Cookie、CORS 的 Access-Control-Allow-Origin/Access-Control-Allow-Credentials、自定义请求头预检都必须在目标 HTTPS 浏览器中验证。纯 JS 不能替代真实浏览器 Network 证据。

## 3. SDK 与播放

- 固定依赖 github.com/beilunyang/openhongguo v0.4.1，下一次修改前核对上游版本与匿名协议实现。
- 当前 WASM bridge 覆盖发现、搜索、搜索提示、短剧详情、分集列表、播放模型和显式设备重置。
- 播放模型中的 URL 只在内存中传递给播放器；CENC 内容密钥从 SDK 的本地推导结果传到临时 ClearKey EME 会话，不写入收藏/历史、URL、日志或长期存储。
- 非加密流先交给 HTMLVideoElement。加密流尝试 org.w3.clearkey EME；这条路径不是对所有浏览器/容器均有效的保证。必须使用真实媒体验证 codec、init data、KID、解密、暂停、seek 和连续播放。
- CENC WASM parser/bridge 目前已有构建 smoke test，但还没有替代 EME 成为所有流的完整解密与渐进播放管线。

## 4. 本地数据

- assets/local-data.js 负责浏览器 localStorage 中的收藏和最近观看记录；只保存作品/分集元数据，不保存播放 URL、访问签名或内容密钥。
- assets/openhongguo-runtime.js 把 SDK 的匿名协议档案存入 IndexedDB。
- 这些状态不经过本站服务端。普通页面刷新不等于清除浏览器存储；清除站点数据或在应用内清空记录才会删除对应数据。

## 5. 构建与验收

- npm run build：静态白名单构建、openhongguo SDK WASM 构建、CENC WASM 构建。
- go vet ./...、go test ./...、JS 语法检查、npm test、两套 WASM smoke tests 都必须通过。
- 自动化通过只证明源代码/构建/协议辅助逻辑；它不代表上游跨域、匿名读取成功、测试站部署或真实视频播放成功。
- 每个逻辑提交更新 HANDOFF-CN.md 和 DEVELOPMENT-LOG-CN.md。生产仓库、生产 Pages、域名、Worker route 默认禁止改动。
