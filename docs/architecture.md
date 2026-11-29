# 贝小果 Next 架构说明

## 1. 定位

本仓库是客户端直连重构线，不是现有生产版本的直接替换。旧版 beixiaoguo-CF 仍负责现有生产功能；beixiaoguo-CF-next 独立验证浏览器直连并逐步实现客户端 SDK、CENC、播放器和缓存。

Pages 与 Workers 是部署/执行组件，不是两条额外产品线。Next 的当前阶段只需要独立静态 HTTPS 测试站；只有证据证明某个特定 API 不能被浏览器直接读取，才评估该 API 的最小 Worker 回退。未授权时不改生产域名和生产部署。

## 2. 目标架构

    Cloudflare Pages / 独立静态站
      └─ HTML / CSS / JavaScript / Go WASM / CENC WASM
             ↓ 页面、代码和 WASM 初始化或更新
    用户浏览器
      ├─ openhongguo Go/WASM + 自定义 Fetch transport
      ├─ IndexedDB：匿名档案、收藏、播放记录、设置
      ├─ OPFS / Cache Storage / IndexedDB：有界的媒体缓存
      ├─ CENC：在本机按 Range 解密
      └─ HTMLVideoElement / 经验证的浏览器播放器路径
             ↓ 需要上游 CORS 允许 JS 读取
    红果 API / 播放 CDN / 视频媒体 CDN

该图是目标设计，不代表当前代码已实现整条链路。当前仍处于直连可行性验证；已有 CENC Go parser 的浏览器 WASM bridge 原型和手动 runtime ping 自检，但没有真实播放模型、内容密钥、解密后片段或播放器的端到端集成。

## 3. 为什么值得验证

视频字节通常远大于播放解析 JSON。若浏览器能直接读取上游媒体 Range，视频就不必经过 CF 代理；CF 可以主要承担页面和 WASM 资源分发。性能收益取决于用户设备访问红果上游的实际网络，不能保证直连总比 CF 更快。

本次架构目标不是不惜代价“消灭所有 Worker”，而是把必须由服务端承担的职责降至最少。若一个小型 API 需要回退，应该先尝试让这个 API 回退，而不是默认整条视频流也回到 CF。

## 4. 源项目职责与可复用部分

- kaixinguo-android：匿名 SDK 初始化、本地设备档案、播放器、CENC/Range 和缓存行为参考。
- openhongguo：匿名协议、签名、Go 核心、WASM bridge 和播放模型。历史源码检查表明，桥接层可由 JS 注入 transport 与 profile store；但完整浏览器兼容性仍需按当前版本实测。
- beixiaoguo-CF：旧版 UI、SDK/CENC WASM 构建、媒体处理和部署方式参考。旧版服务端媒体会话结构不应未经分析就复制到客户端路径。
- beixiaoguo-CF-next：客户端实现和自动化测试唯一归属，除非用户明确要求改旧仓库。
- 当前 Next 的 `internal/cenc`、`cmd/cenc-wasm` 与 `assets/cenc-runtime.js` 是 CENC 核心和桥接原型；WASM ping 不能替代对真实片源密钥、布局、解密输出与播放的验证。

引用源码前重新核对当前分支、版本和实现，不把历史结论当成永久事实。

## 5. 身份状态与密钥边界

- 匿名设备档案是 SDK 协议状态，目标是保存在用户自己的浏览器本地；不等同于账号登录秘密。
- CENC 内容密钥从播放模型推导并在播放时本地使用；不得写日志、URL、长期明文缓存或公开报告。
- 旧版 CF 的 BXG_MEDIA_SECRET 与旧媒体会话 token 封装相关，不是红果 SDK 主密钥；客户端直连路径不应无理由依赖它。
- 注册/重置接口属于有副作用操作，不能放在自动化探测或页面加载流程中；只有在 SDK 阶段完成设计并由用户明确触发时才考虑。

## 6. 最大技术门槛：浏览器 CORS

原生 Android HTTP 客户端不受浏览器 CORS 规则限制，网页 Fetch 受到限制。

- 带 x-* 签名头、非简单请求头、POST 或请求体编码的跨域请求可能触发 OPTIONS preflight。
- 上游必须允许目标 Origin、实际方法和需要的请求头；前端脚本不能强制服务端授权。
- Fetch TypeError 不能独立区分 CORS、DNS、TLS、网络连接或重定向失败。
- mode: no-cors 不会让响应可读，opaque response 不能供 SDK 解析 JSON 或供 CENC 解密。
- API CORS 和视频 CDN Range CORS 必须独立验证。能发出请求不等于 JS 能读取响应；读取到状态码也不等于业务逻辑成功。
- Range 正文是否可读与 Content-Range 是否对 JS 暴露是不同检查项；需要确认 CORS expose headers 配置。

## 7. 分阶段架构路线

### 阶段 0：探测（当前）

仅由用户点击触发两个只读 API Fetch 探测；另外可手动粘贴当前有效媒体 URL，读取 1 KiB Range。没有匿名注册，不持久化完整 URL，不下载整集。

完成门槛：独立 HTTPS 测试来源的桌面 Chrome 真实 Network 证据，分别记录主 API、备用 API 和媒体 Range。之后补 Android Chrome 和 iOS Safari 的关键路径。

### 阶段 1：SDK 浏览器 adapter

在 API CORS 允许时，加载与 SDK 源码匹配的 Go WASM 和 browser runtime，实现 Fetch transport、超时/取消、响应解析和错误分类。不要使用导入 node:http/node:fs 的 Node wrapper 作为浏览器入口。

匿名档案使用 IndexedDB 等本地存储，需测试 load/save、损坏数据和升级迁移。先对一个轻量只读接口运行真实端到端测试，再接搜索、目录、播放等业务。验证浏览器自动 gzip 解压与 SDK 对 Content-Encoding 的处理，避免双重解压。

### 阶段 2：媒体 Range 与 CENC

播放器以小范围、按需的 Range 读取为基本路径，避免整集加载到 RAM。将 Range 获取、密文布局、CENC 解密、缓冲和错误处理拆成可测试的模块。使用不涉及真实秘密的 byte fixture 验证首尾字节、块边界、非对齐区间、短响应与错误偏移；再测试真实短片段。

### 阶段 3：播放器

先验证短片段端到端播放，再测 seek、暂停/继续、切集、换源、重试、断网恢复和切后台。核对目标浏览器对 HTMLVideoElement、MSE、WebCodecs 或其他候选路径的实际支持，不能默认桌面、Android 和 iOS 行为相同。

### 阶段 4：本地数据和缓存

- 匿名档案、收藏、播放记录和设置保存在本地。
- 结构化数据和大媒体数据根据实测选择 IndexedDB、OPFS 或 Cache Storage。
- RAM 和磁盘配额分开限制；媒体读取与预取并发有界。
- 播放优先于预取；换剧后取消旧剧后台任务。
- 按明确预算和淘汰策略清理媒体，播放记录不随媒体缓存清理。
- navigator.storage.estimate() 是估算；请求持久化不保证浏览器永远保留数据。

### 阶段 5：最小回退与发布评估

如果 API 不可直连但视频 CDN 可读取，优先考虑只让 CF 处理必要的播放解析，而视频仍直接到浏览器。如果视频 CDN 自身不允许读取，必须重新评估服务端媒体代理或原生客户端，并明确说明那不再是纯浏览器视频直连。

正式迁移前要有真实端到端测试、目标设备测试、故障恢复和匿名档案迁移方案、并行观察方法、明确回滚步骤及用户批准。

## 8. 当前状态与不可推断事项

当前仓库只完成阶段 0 探测页和 Node 自动化测试；浏览器端 SDK、IndexedDB 档案、CENC、播放器和媒体缓存尚未实现。当前 CI 不测试真实上游网络。2026-11-29 用户提供的媒体 Range 首轮返回 HTTP 403（读取 0 字节，Content-Type 可读，其他区间头未暴露/无此头）；首轮探测请求条件尚未与旧版代理对齐，修正后的 Range 结果仍待真实浏览器重新测试。

不能推断的事项包括：注册接口是否可在浏览器运行、真实 SDK 签名请求是否通过 CORS、实际视频 CDN 是否允许 Range、各浏览器是否能播放目标媒体、国内真实用户的直连速度是否比 CF 更快。所有这些都需要对应证据。
