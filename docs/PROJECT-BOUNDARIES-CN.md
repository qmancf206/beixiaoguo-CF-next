# 项目边界与连接等级路线图

## 仓库边界

- xiaobei206/beixiaoguo-CF：现有维护/生产参考仓库，不随 Next 开发自动修改。
- xiaobei206/beixiaoguo-CF-next：直连分级实验主线，默认沿 main。
- xiaobei206/openhongguo 与 kaixinguo-android：匿名协议、签名、设备档案、播放模型、CENC/Range 的参考实现。

未经用户明确授权，不更改生产 Pages、DNS、域名、Worker route、部署 fork 或正式用户流量。测试必须使用独立 HTTPS Next 站点。

## 连接等级

1. 混合兼容模式：API/设备注册通过 CF；非保护媒体直连上游；CENC 受保护流由 CF Range 解密。
2. 混合路线 A：API/播放信息仍通过 CF；受保护媒体正文由浏览器原生 EME ClearKey 直连上游，失败不自动回退。
3. 全直连实验：浏览器 WASM SDK 直接请求匿名注册/API 和媒体 CDN；保持独立页面与 DEBUG，不因失败而静默切回 CF。

路线 B（本地 Range/WASM CENC）待路线 A 真实设备验收后推进，不用整段 Blob 读取破坏 Range 优势。

主页 DEBUG 和 /direct.html DEBUG 可以互相切换。后续只有凭真实证据才调整默认等级；目标是逐段扩大真实直连范围，而非为了“直连”而牺牲可用性。

## 匿名数据规则

无账号登录、无本站持久用户数据库。收藏和历史留在本地浏览器。全直连 SDK profile 存 IndexedDB；混合模式运行所需 SDK/profile 状态只保留于 CF runtime 内存，不写 KV/D1。首次用户主动加载内容时，SDK 可执行上游匿名设备注册；页面初始加载不自动注册、重置或轮换。

## 证据纪律

区分源码/自动测试/CI/真实浏览器/测试站/生产部署。DEBUG 尽量记录真实请求阶段和浏览器可见信息；对不可读预检状态明确标为不可知，不伪造网络结果。生产部署必须单独明确授权。
