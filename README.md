# 贝小果 Next：客户端直连实验版

这是独立于现有 `beixiaoguo-CF` 的下一代实验仓库。目标不是继续扩大 CF 的视频代理和预缓存，而是把尽可能多的工作交给用户自己的浏览器：

- CF 主要负责静态页面、JavaScript 与 WASM 组件分发。
- 浏览器本机运行 openhongguo SDK，维护匿名设备档案与播放记录。
- 视频源允许跨域读取时，直接从视频 CDN 请求 Range 数据，并在本机完成 CENC 解密和播放。
- 本机缓存写入浏览器磁盘存储，RAM 保持有界。
- 仅在浏览器跨域策略或上游能力确实不允许直连的地方，考虑保留最小化服务端回退。

## 当前阶段

**阶段 0：直连可行性验证。** 当前页面只用于对已知上游执行只读 Fetch/CORS 探测，以及由开发者粘贴一个视频 URL 来测试 Range 读取；它不会注册匿名设备、不会自动请求真实播放地址，也不会持久化用户粘贴的播放 URL。

浏览器限制导致请求失败时，页面会显示“Fetch 失败/可能为跨域或网络限制”，不会武断地将所有失败归因于 CORS。需在真实浏览器中验证，Node 测试不能代替浏览器实测。

## 关键源项目

- [开心果 Android](https://github.com/xiaobei206/kaixinguo-android)：原生客户端参考，匿名 SDK、播放器、按 Range 解密和本地播放缓存。
- [openhongguo](https://github.com/xiaobei206/openhongguo)：匿名红果 SDK；Go 核心可编译为 WASM，支持注入网络 transport 和 profile store。
- [现有贝小果 CF](https://github.com/xiaobei206/beixiaoguo-CF)：参考其 UI、SDK WASM 构建和 CENC WASM 实现；本仓库不修改或替代现有生产版。

## 阅读顺序

1. [架构方案](docs/architecture.md)
2. [直连验证方案与结果记录](docs/direct-connect-validation.md)
3. [HANDOFF-CN.md](HANDOFF-CN.md)：当前可证实状态与下一步
4. [AGENTS.md](AGENTS.md) 和 [PROTOCOL.md](PROTOCOL.md)：开发与交接规则

## 本地运行

当前是纯静态页面，无构建依赖：

```sh
python -m http.server 8080
```

打开 `http://localhost:8080`。注意：一些浏览器安全行为可能因 localhost、HTTPS 部署来源、移动端浏览器而不同；最终结论应在目标部署域名和实际设备上验证。

## 状态声明

- 已知：安卓客户端能直接运行 SDK 并在本机执行 CENC 解密。
- 已知：openhongguo 的 Node/WASM 接口可注入自定义 transport 与 profile store。
- 未知：红果片库 API、匿名注册接口和视频 CDN 是否允许目标浏览器来源直接读取，特别是带签名请求头的 Fetch 与视频 Range。
- 未知：真实上游链路端到端成功前，尚不能宣称客户端直连方案已完成或一定比 CF 中转更快。

本项目主要用于个人技术研究与兼容性验证。遵守上游项目免责声明和相关服务规则；不要进行大规模请求或无必要的匿名设备注册。
