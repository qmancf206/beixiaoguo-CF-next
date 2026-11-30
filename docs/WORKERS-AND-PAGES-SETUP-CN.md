# Next 独立测试站：Pages 与 Workers 配置

## 推荐先建 Pages 测试站

本仓库默认只在独立测试域名运行，不绑定现有生产域名。

1. 在 Cloudflare 新建 Pages 项目，连接 GitHub 仓库 xiaobei206/beixiaoguo-CF-next，分支 main。
2. Build command：npm run build。
3. Output directory：public。
4. Pages 运行时读取根目录 wrangler.jsonc 的 pages_build_output_dir 与 nodejs_compat 配置。
5. 如果需要验证 CENC 受保护流，在该 Pages 项目的环境变量/Secrets 中单独配置 BXG_MEDIA_SECRET（至少 32 个字符）。不要复用生产 Secret，不要把 Secret 放在 Git 或诊断包中。
6. 部署后先验证主页版本和混合模式，再用 DEBUG 的连接等级选择切换到 /direct.html 进行全直连。

## 单独测试 Workers 目标时

仓库提供 wrangler.worker.jsonc 和 worker.js；Worker 名称已经区分为 beixiaoguo-cf-next-worker，静态资源来自 public，API 由同一 functions handler 处理。若部署到一个独立测试 Worker，必须为该 Worker 自己配置所需的 BXG_MEDIA_SECRET；Pages Secret 与 Worker Secret 不共享。不要在没有授权时改写现有生产 Worker route。

## 构建验证

CI 的 Pages Functions smoke 与 Worker runtime smoke 在本地 Wrangler 进程中完成，不会自动部署 Cloudflare 生产环境。部署后仍需要按 HANDOFF-CN.md 的两种连接模式完成真实 HTTPS 验收。
