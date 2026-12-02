## v0.1.47 — 同步 openhongguo v1.0.2

- 浏览器全直连实验默认 SDK 源码从 v1.0.0 升级到自有正式 Release v1.0.2，并记录固定 commit，避免滚动 main 造成构建漂移。
- Go 模块依赖同步改为自有 fork 的 v1.0.2；保留 `BXG_OPENHONGGUO_REF` 供显式实验覆盖。
- 保留默认 Cloudflare 兼容播放路径、现有 CENC/Range 诊断和运行时恢复逻辑；本次 CI 不会部署到生产 Pages/Worker。
- CI 通过后发布实验版本源码快照与 SDK 构建元数据；这不代表全直连媒体播放已完成实机验收。

## Release verification — 2026-12-02

- 正式校验固定的自有 openhongguo v1.0.2（commit `68fd4d23afd8f2688bae874b37ea1604b518cb79`）。
- GitHub Actions run `46893019611`：Linux build/smoke 与 Windows test 两个 job 全部通过，覆盖 SDK Go 测试、WASM 构建、Pages Functions 运行时 smoke、Workers dry-run 与运行时 smoke。
- 本次 v0.1.47 为实验性 prerelease；工作流不会向生产 Cloudflare Pages 或 Worker 部署。浏览器全直连和真实媒体播放仍需实际环境验收。
