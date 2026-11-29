import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { copyFile, mkdtemp, mkdir, readFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = process.cwd();
const GO_VERSION = "1.27.4";
const GO_LINUX_AMD64_SHA256 = "7226736c2339719cda28fbf3a54d71aa63bcefe376e98cef00034268dab24840";

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: options.cwd || ROOT, env: options.env || process.env, encoding: "utf8", stdio: options.capture ? ["ignore", "pipe", "pipe"] : "inherit", windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const details = options.capture ? String(result.stderr || result.stdout || "").trim() : "";
    throw new Error(command + " " + args.join(" ") + " failed with exit code " + result.status + (details ? ": " + details : ""));
  }
  return options.capture ? String(result.stdout || "").trim() : "";
}

function supportsGo122(versionOutput) {
  const match = String(versionOutput).match(/go(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return false;
  const major = Number(match[1]);
  const minor = Number(match[2]);
  return major > 1 || (major === 1 && minor >= 22);
}

async function sha256File(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function resolveGo(workDir) {
  const installed = spawnSync("go", ["version"], { encoding: "utf8", windowsHide: true });
  if (installed.status === 0 && supportsGo122(installed.stdout)) {
    return { command: "go", version: installed.stdout.trim(), pathPrefix: "" };
  }
  if (process.platform !== "linux" || process.arch !== "x64") {
    throw new Error("构建 CENC WASM 需要 Go 1.22+。请安装 Go 后重试；未能自动安装当前平台的工具链。");
  }
  const archiveName = "go" + GO_VERSION + ".linux-amd64.tar.gz";
  const archivePath = join(workDir, archiveName);
  const response = await fetch("https://go.dev/dl/" + archiveName);
  if (!response.ok || !response.body) throw new Error("下载 Go 工具链失败：HTTP " + response.status);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(archivePath));
  const actual = await sha256File(archivePath);
  if (actual !== GO_LINUX_AMD64_SHA256) throw new Error("Go 工具链 SHA-256 校验失败；拒绝执行未验证的下载文件。");
  const toolchainRoot = join(workDir, "toolchain");
  await mkdir(toolchainRoot, { recursive: true });
  run("tar", ["-xzf", archivePath, "-C", toolchainRoot]);
  const command = join(toolchainRoot, "go", "bin", "go");
  const version = run(command, ["version"], { capture: true });
  if (!version.includes("go" + GO_VERSION)) throw new Error("安装后的 Go 工具链版本不匹配：" + version);
  return { command, version, pathPrefix: join(toolchainRoot, "go", "bin") };
}

async function main() {
  const tempRoot = await mkdtemp(join(tmpdir(), "bxg-cenc-wasm-"));
  try {
    const go = await resolveGo(tempRoot);
    const env = { ...process.env, GOTOOLCHAIN: "local", PATH: [go.pathPrefix, process.env.PATH || ""].filter(Boolean).join(process.platform === "win32" ? ";" : ":"), GOOS: "js", GOARCH: "wasm" };
    const outputDir = resolve(ROOT, "dist", "assets");
    await mkdir(outputDir, { recursive: true });
    const wasmPath = join(outputDir, "cenc.wasm");
    run(go.command, ["build", "-trimpath", "-ldflags=-s -w", "-o", wasmPath, "./cmd/cenc-wasm"], { env });
    const goroot = run(go.command, ["env", "GOROOT"], { capture: true });
    const runtimeCandidates = [join(goroot, "lib", "wasm", "wasm_exec.js"), join(goroot, "misc", "wasm", "wasm_exec.js")];
    let runtimeSource = null;
    for (const candidate of runtimeCandidates) { try { await readFile(candidate); runtimeSource = candidate; break; } catch {} }
    if (!runtimeSource) throw new Error("未在 Go 安装目录中找到 wasm_exec.js；拒绝发布无法启动的 WASM 文件。");
    const runtimeTarget = join(outputDir, "wasm_exec.js");
    await copyFile(runtimeSource, runtimeTarget);
    const wasmSize = (await readFile(wasmPath)).byteLength;
    const runtimeSize = (await readFile(runtimeTarget)).byteLength;
    if (wasmSize < 100000 || runtimeSize < 10000) throw new Error("CENC WASM 产物或运行时文件异常过小。");
    process.stdout.write("[cenc] built Go/WASM " + JSON.stringify({ go: go.version, wasmBytes: wasmSize, runtimeBytes: runtimeSize }) + "\n");
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
}

await main();
