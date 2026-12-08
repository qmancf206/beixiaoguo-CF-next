import { copyFile, mkdir } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";

const files = [
  ["assets/app.js", "public/assets/direct-app.js"],
  ["assets/client.css", "public/assets/direct-client.css"],
  ["assets/openhongguo-runtime.js", "public/assets/openhongguo-runtime.js"],
  ["assets/local-data.js", "public/assets/local-data.js"],
  ["assets/clear-key.js", "public/assets/clear-key.js"],
  ["assets/cenc-probe.js", "public/assets/cenc-probe.js"],
  ["assets/wasm-runtime-lifecycle.js", "public/assets/wasm-runtime-lifecycle.js"],
  ["assets/route-b.js", "public/assets/route-b.js"],
];

for (const [from, to] of files) {
  const source = resolve(process.cwd(), from);
  const target = resolve(process.cwd(), to);
  if (!target.startsWith(resolve(process.cwd(), "public") + sep)) {
    throw new Error("Direct client build target escaped public output: " + to);
  }
  await mkdir(dirname(target), { recursive: true });
  await copyFile(source, target);
}
process.stdout.write("Built direct-connect experiment assets.\n");
