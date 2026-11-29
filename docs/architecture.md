# 贝小果 Next 架构

## 核心思路
当前版本把 SDK、播放解析、媒体会话代理和 CENC Range 解密放在 CF 数据通路中间。Next 的目标是把尽可能多的逻辑与视频字节处理迁到用户设备，降低对 CF 到用户这段视频传输链路的依赖。

```text
目标：
CF 静态资源
  └─ HTML / JS / WASM / CSS
       ↓ 初次加载或版本更新
用户浏览器
  ├─ openhongguo Go/WASM + Fetch transport
  ├─ IndexedDB：匿名设备档案、收藏、播放记录、设置
  ├─ OPFS / Cache Storage / IndexedDB：有界的本地媒体缓存
  ├─ CENC WASM：在本地按 Range 解密
  └─ HTMLVideoElement：播放
       ↓ Fetch API（前提是上游允许 CORS）
红果片库 API / 媒体 CDN
```

## 为什么值得这样做
视频文件会比播放解析 JSON 大几个数量级。若浏览器能直接读取上游媒体 Range 响应，视频字节就不必经过 CF 代理；CF 仍负责初次页面和 WASM 分发，但不再为每段视频承担中转流量。真实收益取决于用户设备到上游的网络质量，不能保证直连一定更快。

## 从现有项目复用什么
- `kaixinguo-android`：匿名 SDK 初始化、本地观看记录、播放队列、媒体 Range 缓存与 CENC 按需解密的参考实现。
- `openhongguo`：Go 核心可编译为 js/wasm。其 WASM bridge 通过 JS 回调接受 `transport`、`profile.load/save/reset` 和日志函数；因此浏览器端可以编写自己的 Fetch transport 与 IndexedDB profile store，而不使用 Node 的 `node:http`、`node:fs`。
- 现有贝小果 CF：可参考 SDK/CENC WASM 的构建办法、前端 UI 和已验证过的 CENC 布局算法。

## 需要准确区分的密钥
- openhongguo 默认匿名实现不需要单独提供服务器主密钥。
- 匿名设备档案包含设备标识、服务端分配的匿名设备状态和心跳信息；它应留在每个浏览器的本地存储中。
- CENC 内容密钥由 SDK 从播放模型推导，客户端可以本地临时使用，但不要放进 URL、日志或长期明文持久化。
- 旧版 CF 的 `BXG_MEDIA_SECRET` 是旧媒体会话令牌封装机制的一部分。客户端直连媒体方案应不再需要该服务端令牌。

## 最大技术门槛：浏览器 CORS
Android 原生 HTTP 客户端不受浏览器 CORS 限制。网页跨域使用 Fetch 则必须获得上游授权：
- SDK 的签名请求使用自定义 `x-*` 请求头及 POST/gzip 等组合，通常会触发 OPTIONS preflight。
- 上游必须允许实际 Origin、请求方法和所需请求头。没有许可时，浏览器 JavaScript 无法读出响应正文。
- `mode: "no-cors"` 不可解决问题，因为会返回 opaque response，无法供 SDK JSON 解析或 CENC 解密使用。
- 视频 Range 请求需要独立验证；即使 API 可读，也不能推断视频 CDN 一定允许 CORS。

## 分阶段路线

### 阶段 0：可行性诊断（当前）
只读 API CORS/preflight 探测、手动媒体 Range 探测。不得自动注册匿名设备。

### 阶段 1：客户端 SDK 原型
若 API CORS 可用，把 openhongguo Go/WASM、对应浏览器运行时和自定义 Fetch transport 加进项目；匿名档案存 IndexedDB。只测试一个轻量只读接口，确认签名头、响应压缩/解码和错误处理正确。

### 阶段 2：媒体直连 + 本地 CENC
将播放模型与内容密钥留在客户端运行时，用 Fetch Range 获取视频源字节，复用 CENC WASM 做流式/按段解密。验证 seek、进度条、重试、备选源、MIME 和浏览器解码支持。

### 阶段 3：混合回退
若 API CORS 被阻止但视频 CDN 可读，考虑让现有或最小 CF API 只负责获取播放模型；尽量让视频媒体本身直达客户端。如果媒体 CDN 本身不允许 CORS，就必须重新评估服务器代理或受支持的原生客户端，而非假装直连成功。

### 阶段 4：本地缓存与 UI
- 播放记录、收藏、设备档案都留在本机。
- 本机视频缓存写磁盘，不把整集放进 RAM；RAM 限制与磁盘配额分开管理。
- 初期缓存后续 10 集，下载并发可配置且有界；播放优先级最高。
- `navigator.storage.estimate()` 只提供估算；请求持久化也不保证浏览器永不回收数据。
- 换剧后停止旧剧后台任务，按容量预算清理旧媒体；播放记录不随视频清理。

## 当前尚不能下结论的事项
没有实际目标浏览器的探测结果前，尚不能确定：
1. 注册 API 是否允许网页直接 POST。
2. 签名 GET/POST 是否通过浏览器 CORS preflight。
3. 视频源是否允许跨域 Range 读取以及是否暴露必要响应头。
4. 客户端 WASM 运行时与浏览器的 WebAssembly、gzip 和 IndexedDB API 的兼容性。
5. 中国大陆设备直接访问上游的实际速度相较现有 CF 代理是否改善。
