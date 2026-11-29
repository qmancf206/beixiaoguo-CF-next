# Cloudflare Pages 与 Workers 创建、部署教程（贝小果 Next）

> 本文按 2026-11-29 核对的 Cloudflare 官方控制台与文档编写。界面文字可能略有变化，以 Cloudflare 当前界面为准。
>
> **重要决策：贝小果 Next 当前只需要创建一个独立 Pages 测试站。暂时不要新建 Next Worker。** Worker 教程放在后半部分，供阶段 0 证明有必要时使用。

## 1. Pages、Workers 与 Pages Functions 的区别

| 项目 | 主要用途 | Next 当前是否需要 |
|---|---|---|
| Cloudflare Pages | 静态网站；连接 GitHub 后自动构建发布 | **需要：现在发布诊断页** |
| Cloudflare Worker | 独立运行服务端 JavaScript/TypeScript 逻辑，默认可以使用 workers.dev 地址 | 暂时不需要，等真实测试证明需要 API 回退再决定 |
| Pages Functions | 在同一个 Pages 项目通过根目录 functions/ 添加 API 路由 | 将来若只需少量 JSON API，可优先评估，不一定需要独立 Worker |

Pages Git 集成支持提交后自动部署与非生产分支预览。选择 Git 集成后，不能把同一个 Pages 项目切换到 Direct Upload，因此本项目从一开始就应选 Git 集成。

官方文档：
- Pages Git integration：https://developers.cloudflare.com/pages/get-started/git-integration/
- Pages 静态 HTML：https://developers.cloudflare.com/pages/framework-guides/deploy-anything/
- Pages Functions 入门：https://developers.cloudflare.com/pages/functions/get-started/
- Workers Dashboard 入门：https://developers.cloudflare.com/workers/get-started/dashboard/
- Workers Git Builds：https://developers.cloudflare.com/workers/ci-cd/builds/

## 2. 建议创建的资源名称

先使用独立测试资源，名称可按可用性调整：

- Pages 项目：beixiaoguo-cf-next-test
- Pages 测试网址通常形如：https://beixiaoguo-cf-next-test.pages.dev
- 未来可选 Worker：bxg-next-api-test
- 未来可选 Worker 地址形如：https://bxg-next-api-test.<账户子域>.workers.dev

**不要**把 Next Pages 绑定到生产 p.hiu.us.kg，不要覆盖 w.hiu.us.kg 的生产 Worker 路由，不要把静态实验仓库接入现有生产 Worker。

## 3. 一次性准备

1. 登录 https://dash.cloudflare.com/
2. 确认选中正确的 Cloudflare 账户。
3. 确认 GitHub 仓库存在且已有 main 分支：https://github.com/xiaobei206/beixiaoguo-CF-next
4. 授权时尽量只给测试仓库所需权限。如果 GitHub 安装页面可选仓库，避免授予整个 GitHub 账号所有仓库的无必要访问。
5. 不需要准备红果密钥、匿名设备档案、内容密钥或 Worker secrets。

## 4. 创建 Pages 测试站（当前要做）

### 第一步：进入创建流程

在 Cloudflare Dashboard 中：

1. 打开 Workers & Pages。
2. 点击 Create application。
3. 选择 Pages。
4. 选择 Connect to Git（部分界面可能显示 Import an existing Git repository）。
5. 选择 GitHub；首次使用时按提示安装/授权 Cloudflare GitHub App。

### 第二步：选择仓库

选择：

    xiaobei206/beixiaoguo-CF-next

如果列表里找不到：
- 检查 Cloudflare GitHub App 是否安装到拥有该仓库的 GitHub 账号；
- 在 GitHub Settings → Applications 检查 Cloudflare 应用的仓库权限；
- 如果只授权了部分仓库，将 beixiaoguo-CF-next 加入授权列表后返回重试。

### 第三步：设置 Pages 构建参数

建议如下：

| 控制台字段 | 值 |
|---|---|
| Project name | beixiaoguo-cf-next-test |
| Production branch | main |
| Framework preset | None / 不使用框架 |
| Root directory | 留空（仓库根目录） |
| Build command | npm run build |
| Build output directory | dist |

为什么不是直接发布仓库根目录？

仓库根目录有开发规则、交接文档、开发日志、测试文件和架构文档。把根目录直接作为静态发布目录会将这些文件也公开成网站资源。本项目现在使用 scripts/build-static.mjs 通过明确白名单，仅将 index.html 与 assets 下的三个浏览器文件复制到 dist/。

### 第四步：部署

1. 检查项目名称、生产分支和构建目录无误。
2. 点击 Save and Deploy、Begin setup 或 Deploy（具体文字随界面版本变化）。
3. 等待构建结束，确认部署状态为 Success。
4. 打开 Cloudflare 显示的 pages.dev 地址。

这是独立测试 Pages 项目。推送到 main 会更新此测试站，但不会更新现有生产 Pages，前提是你没有误选旧生产项目。

### 第五步：验证页面

依次检查：

1. 首页能看到“贝小果 Next · 直连实验台”。
2. 样式正常，不是无样式纯文本。
3. DevTools → Network / Console 没有 assets/probe.js、assets/report.js 或 assets/style.css 的 404 / 语法错误。
4. 点击“检测浏览器能力”，页面显示 MSE/MMS、WebCrypto、OPFS 等公开能力；这项检测不请求上游。
5. API 探测和 Range 探测都是手动触发，不要在准备好实测条件前点击。
6. 能导出脱敏 JSON；分享前仍要人工检查。

同时检查以下路径应当不存在：
- /AGENTS.md
- /HANDOFF-CN.md
- /tests/direct-probe.test.mjs
- /docs/TEST-AND-DEPLOY-CN.md

如果这些内部文件能从网站直接打开，说明发布目录设置错误，应暂停实测并修正。

## 5. 自定义测试域名（可选）

第一次测试直接用 pages.dev 即可，不需要修改 DNS 或 NS。

若之后确实需要测试子域：
1. 为测试单独选一个子域，不能用生产域名。
2. 在 Pages 项目打开 Custom domains。
3. 选择 Setup a custom domain，输入测试子域并按向导激活。
4. 检查 DNS 记录指向新测试 Pages 项目。

不要使用 p.hiu.us.kg、w.hiu.us.kg 或任何当前承载生产流量的域名；不需要更改整个域名的 NS。

官方资料：https://developers.cloudflare.com/pages/configuration/custom-domains/

## 6. Pages 自动部署、日志与回滚

### 自动部署

使用 Git 集成后，推送 main 新提交会重新构建并更新这个独立测试项目。非生产分支可以生成 Preview 部署；本项目没有明确需要时不必创建额外分支。

### 部署失败

1. Workers & Pages → beixiaoguo-cf-next-test → Deployments。
2. 打开失败部署，查看 Build log。
3. 确认构建命令为 npm run build，输出目录为 dist。
4. 检查 package.json、scripts/build-static.mjs 和当前 GitHub main。
5. 修复后推送新提交，让测试项目重新部署。

### 回滚

优先在 GitHub 做可审查的 revert 提交，让测试站重新部署至可追踪的代码状态。若在 Cloudflare 面板回退 deployment，先核对操作对象确实是 Next 测试项目，而非生产项目。

## 7. 什么时候才需要 Worker？

阶段 0 的纯静态诊断页面不需要 Worker。

- API 浏览器 CORS 失败，但视频 CDN 的 Range 正文可以跨域读取：考虑只为搜索/播放解析等轻量 JSON 请求做服务端回退，视频继续由浏览器直连。
- API 和媒体都允许浏览器读取：先做最小客户端 SDK/媒体解密原型，暂时可能不需要 Worker。
- 视频 CDN 无法允许浏览器读取正文：单独创建 Worker 不会自动消除代理视频的成本；需重新比较旧 CF 方案与原生客户端。

若将来仅需要给当前网站增加少量 JSON API，先比较 Pages Functions。它和 Pages 静态站可以在同一个项目内部署，不一定需要两个独立产品/部署目标。

## 8. 创建独立 Worker 的 Dashboard 流程（未来需要时）

### 方法 A：快速部署一个无副作用健康检查 Worker

1. 在 Cloudflare Dashboard 打开 Workers & Pages。
2. 点击 Create application。
3. 选择 Create Worker（或界面提供的 Hello World Worker）。
4. 命名为 bxg-next-api-test。
5. 首次部署到系统提供的 workers.dev 地址，不添加自定义域名或生产 route。
6. 进入代码编辑界面，替换为下面这个健康检查示例。
7. Save and Deploy 后访问 /health。

示例只确认 Worker 部署和 JSON 响应，不会访问红果，也不是代理：

    export default {
      async fetch(request) {
        const url = new URL(request.url);

        if (url.pathname === "/health" && request.method === "GET") {
          return Response.json(
            {
              ok: true,
              service: "bxg-next-api-test",
              timestamp: new Date().toISOString()
            },
            {
              headers: { "Cache-Control": "no-store" }
            }
          );
        }

        return new Response("Not Found", { status: 404 });
      }
    };

测试方式：打开 Worker 的 workers.dev 地址并追加 /health，应收到包含 ok: true 的 JSON；其他路径返回 404。

注意：workers.dev 地址可能公开可访问。不要把这个样例扩展为允许任意目标 URL 的公开代理。真正的 API 回退必须限制上游 host、路径、方法、请求大小和返回类型，并设计速率限制与错误处理。

### 方法 B：Worker 连接 GitHub 自动部署

Cloudflare 官方当前流程：

1. Workers & Pages → Create application。
2. 选择 GitHub 或 GitLab。
3. 按提示授权 Git provider。
4. 选择专门的 Worker 代码仓库。
5. 配置构建、部署参数。
6. Save and Deploy。
7. 后续推送 Git commit 触发自动构建和部署。

连接已有 Worker 的入口通常是 Worker → Settings → Builds → Connect。Worker 在 Dashboard 中的名称必须与所选目录下 Wrangler 配置中的 name 一致，否则构建可能失败。

官方文档：https://developers.cloudflare.com/workers/ci-cd/builds/

**不要现在就把 beixiaoguo-CF-next 静态仓库直接连接为 Worker。** 它目前没有专门的 Worker 入口和 Wrangler 配置。Cloudflare 可能尝试自动生成配置或要求修改仓库；阶段 0 没必要增加这个部署目标。

未来可创建专用 API 仓库，或在当前 Pages 仓库中按需添加 Pages Functions。不要为了“Pages 和 Worker 都创建过”而维护没有业务用途的 Worker。

## 9. Worker 安全配置原则

- 初期只通过 workers.dev 测试，不挂生产域名或 route。
- 不绑定旧生产的 KV、R2、D1 等资源，除非另行评估。
- 普通配置可用 Variables；敏感值使用 Cloudflare Secrets / Secret 类型，不要放明文变量或提交到 GitHub。
- 测试 Worker 只允许必要路由和方法，不做任意 URL 开放代理。
- 若浏览器需要跨域访问测试 Worker，CORS 只放行必要的测试 Origin、方法和请求头。若不需要 Cookie/凭证，不要启用凭证式跨域访问。
- 任何生产流量切换、生产域名绑定、生产 route 变更都需要用户明确授权。

## 10. 给贝小果 Next 的执行顺序

1. 创建 Pages 测试项目，绑定 xiaobei206/beixiaoguo-CF-next 的 main。
2. 构建命令使用 npm run build，输出目录使用 dist。
3. 打开 pages.dev 地址，先运行不发上游请求的浏览器能力检测。
4. 在独立 HTTPS 来源测试 API 和 3～5 条不同视频 CDN 来源的 Range，保存脱敏 JSON。
5. 将脱敏结果填入 docs/direct-connect-validation.md，让 GPT 依据证据判断架构。
6. **只有当结果证明需要服务端控制面时，才创建 Pages Functions 或独立 Worker。**

本阶段目标是取得真实 CORS、Range 和浏览器能力证据，不是提前建立没有实际用途的双重部署架构。
