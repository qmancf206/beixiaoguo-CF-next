# 贝小果 Next 架构：混合基线与全直连实验

## 两种连接等级

### 混合模式（主页，默认基线）

public/assets/app.js 调用同站 /api/v1/*。Cloudflare Pages Functions/独立 Workers 共用 functions/api/v1/[[path]].js 和 worker.js 处理真实匿名 API、SDK profile、播放模型、图片和 DEBUG。普通非受保护媒体可由浏览器直连上游地址；CENC 受保护媒体使用媒体会话令牌，通过 CF 边缘 Range 读取与 AES-CTR 解密。保留完整 CF 版用户功能。

### 全直连实验（/direct.html）

页面加载本地 Go/WASM 版 openhongguo SDK，通过浏览器 Fetch 直接请求上游匿名注册/API，再直接请求媒体 CDN 并尝试原生 EME ClearKey。这条路径不经过 Next API handler；若浏览器阻挡注册预检，推荐就不会到达 API 阶段。实验页 DEBUG 会记录真实 transport 事件而不是只显示 SDK 最外层错误。v0.1.29 默认 Fetch credentials=include，可切换 omit 诊断；omit 仍受 OPTIONS 预检约束，且可能失去上游 Cookie 会话。

## 数据与匿名

本站不提供账号或密码，不建立持久用户数据库。全直连 SDK 档案放浏览器 IndexedDB；收藏/历史放 localStorage。混合模式为复用同一 SDK，Cloudflare 运行实例内存保存短期 client/profile map，没有写入 KV/D1/数据库。上游匿名设备注册属于上游 SDK 协议步骤；不能把本站无账户误述为上游完全不产生设备级记录。

## DEBUG 路径

- 混合模式：前端本地日志 + X-BXG-Trace-ID/X-BXG-Debug 每请求 trace + /api/v1/debug/logs 运行实例事件；覆盖上游请求/响应、Go/WASM 运行状态、图片、播放模型、媒体、CENC Range/解密、媒体会话 Secret/失效错误。v0.1.29 诊断阶段关闭多集 edge prefetch，后端入口返回 410，不能再触发多集 SDK 解析或整段媒体预热；单集播放解析和按需 Range 仍可用。
- 全直连：浏览器本地事件流；覆盖 Fetch 请求/响应/错误、credentials 模式、可读的 CORS 和 Range 头、profile store、SDK 方法调用、浏览器异常、video 状态及能力信息。桥接会在 SDK 调用失败信息中附加该调用捕获的底层 Fetch 错误。

## 验证边界

CI 的 Pages/Workers smoke 只在本地 Wrangler 运行时验证静态资源、WASM 初始化、handler 与 Mock 传输。它不向真实上游自动注册设备，也不验证目标浏览器 CORS 或实际视频解码。真实直连和播放须在独立 HTTPS 测试站验证；不对生产站切流。
