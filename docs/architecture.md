# 贝小果 Next 架构说明

## 当前实现

v0.0.6 是匿名浏览器客户端原型。Cloudflare 静态站只负责页面和 WASM 资源；浏览器本地运行 openhongguo Go SDK，发起匿名内容 API 请求，并直接把取得的媒体地址交给 HTMLVideoElement / EME。

    独立静态 HTTPS 站
      ├─ index.html / client.css / app.js
      ├─ openhongguo.wasm + wasm_exec.js
      └─ cenc.wasm + cenc-runtime.js
                ↓ 加载运行时（不发业务请求）
    用户浏览器
      ├─ openhongguo Go/WASM
      │    └─ Fetch transport → 上游匿名 API
      ├─ IndexedDB → SDK 匿名设备档案
      ├─ localStorage → 收藏 / 最近观看
      ├─ 播放模型 → 直接媒体 CDN URL
      └─ HTMLVideoElement + 临时 ClearKey EME
                ↓ CORS / Cookie / codec 约束
    红果 API / 设备注册 / 播放接口 / 媒体 CDN

## 隐私与匿名行为

本站不提供登录、不创建用户账户、也没有自建用户数据库。收藏和观看历史只保存在浏览器；SDK 匿名设备协议状态同样保存于本地。需要区分的是：SDK 首次真实读取时可能向上游注册匿名设备，因此不能据此声称上游完全没有设备级记录；这不等于本站保存了用户账号或观看历史。

## 运行链路

1. 页面初始只渲染静态 UI，不自动发起上游请求。
2. 用户主动加载推荐或搜索时，初始化 Go/WASM SDK 客户端并发起匿名读取。
3. SDK 的 ProfileStore 由 IndexedDB 提供，Transport 由 Fetch 提供。浏览器对 Cookie、响应头和 CORS 的限制是核心待验证边界。
4. 打开详情时按 SDK 协议读取作品与分集。点播放后解析播放模型，选择有媒体 URL 的流。
5. 非加密媒体直接播放；受保护媒体把 SDK 本地推导的内容密钥交给临时 ClearKey EME 会话尝试播放。此路径尚需真实浏览器验证，并不是全平台保证。
6. 本地收藏与观看记录不保存媒体 URL 和密钥。

## 限制与后续路线

- CENC WASM 目前已构建和 smoke test，但尚未整合为全平台的 MP4 Range/增量解密播放器。
- 跨站 cookie、API CORS、上游签名兼容、实际媒体 codec、EME 初始化、seek 和长时间播放必须在独立 HTTPS 测试站确认。
- 只有实际证据表明某个具体 API 被 CORS 阻挡时，才考虑最小 API 回退。不能因为 API 失败就默认把所有媒体字节转回 Worker。
- 生产仓库与生产 Pages、域名和 Worker route 均不在本次改动范围内。
