# 第三方组件说明

## openhongguo

- 上游仓库：https://github.com/xiaobei206/openhongguo
- 混合模式：构建脚本克隆并检查该仓库当前 main，构建运行时 WASM 产物与诊断构建信息。
- 全直连实验：使用同一构建阶段检出的 openhongguo Go 源码，构建独立浏览器 Go/WASM bridge，避免浏览器实验和服务端使用完全不同的 SDK 源码版本。
- 构建结果写入 node_modules/openhongguo 与 public/assets；上游源码未复制进 Next 仓库。
- 上游 README/许可证包含该项目自己的使用条件与免责声明。继续分发或变更使用场景前，应阅读上游许可证与免责声明。

openhongguo 是第三方开源项目，不代表与红果官方存在关联。
