# 项目边界、两条开发线与路线图

## 1. 生产维护线与 Next 客户端线

- xiaobei206/beixiaoguo-CF：现有生产维护线。维持现有部署，不因 Next 开发而顺带更改。
- xiaobei206/beixiaoguo-CF-next：匿名浏览器客户端重构线，主页面直接调用 openhongguo Go/WASM SDK。
- kaixinguo-android：原生客户端匿名初始化、播放器、CENC/Range 行为的参考。
- openhongguo：匿名协议、SDK、签名、播放模型与本地密钥推导实现的首要参考。

Pages 和 Workers 是部署/执行组件，不是独立的产品开发线。Next 默认先作为独立静态 HTTPS 站运行，未经用户明确授权不更改现有生产 Pages、域名或 Worker route。

## 2. 产品原则

不创建本站账户、不加入密码登录、不维护用户账户或观看历史服务端数据库。匿名 SDK 协议状态、收藏、历史与设置保留在用户浏览器。不要把“匿名项目”误做成登录产品，也不要把手工 URL 诊断器作为主要产品体验。

SDK 首次真实读取时可能会与上游注册匿名设备，这属于上游匿名协议的一部分；本站不接收这些状态，不等于承诺上游绝不记录任何技术日志。

## 3. 当前版本和路线

v0.0.6 已完成：
- 浏览器 Go/WASM SDK bridge 和真实匿名 API 方法入口。
- IndexedDB 匿名档案、本地收藏和播放记录。
- 推荐、搜索、详情、分集、播放模型与媒体播放器初始链路。
- 非加密流直连播放、受保护流尝试 EME ClearKey。
- 自动化静态构建、SDK/CENC WASM smoke test。

下一阶段依据独立 HTTPS 测试站的真实证据处理：API CORS 和 Cookie、匿名读取是否成功、媒体直连、EME/CENC、播放/seek/连续性。若个别 API 不能直连，再研究最小回退；不扩大到所有媒体。

## 4. 验收纪律

明确区分代码、Node/Go 测试、CI、浏览器真实 API 请求、独立测试站部署和生产部署。只在实际拿到证据之后说通过。每个逻辑提交更新 HANDOFF-CN.md 与 DEVELOPMENT-LOG-CN.md。
