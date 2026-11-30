import { mkdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const tidy = spawnSync("go", ["mod", "tidy"], {
  cwd: root,
  env: process.env,
  encoding: "utf8",
  windowsHide: true,
});
if (tidy.error) throw tidy.error;
if (tidy.status !== 0) {
  throw new Error("Go module dependency resolution failed: " + String(tidy.stderr || tidy.stdout || "").trim());
}

const output = resolve(root, "dist", "assets", "openhongguo.wasm");
await mkdir(resolve(root, "dist", "assets"), { recursive: true });
const result = spawnSync("go", ["build", "-trimpath", "-ldflags=-s -w", "-o", output, "./cmd/openhongguo-wasm"], {
  cwd: root,
  env: { ...process.env, GOOS: "js", GOARCH: "wasm" },
  encoding: "utf8",
  windowsHide: true,
});
if (result.error) throw result.error;
if (result.status !== 0) {
  throw new Error("openhongguo WASM build failed: " + String(result.stderr || result.stdout || "").trim());
}
process.stdout.write("Built browser openhongguo SDK WASM.\n");
