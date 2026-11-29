import { copyFile, mkdir, rm } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Deliberately allowlist public-site files. Do not copy the repository root:
// docs, tests, handoff notes, and development rules belong in GitHub, not the
// public Pages asset bundle.
const publicFiles = [
  "index.html",
  "assets/probe.js",
  "assets/cenc-runtime.js",
  "assets/report.js",
  "assets/media-range.js",
  "assets/style.css",
];

export async function buildStaticSite({ rootDir = projectRoot, outDir } = {}) {
  const root = resolve(rootDir);
  const output = resolve(outDir ?? resolve(root, "dist"));

  if (!output.startsWith(root + sep)) {
    throw new Error("Build output must be a child directory of the project root.");
  }

  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });

  for (const relativePath of publicFiles) {
    const source = resolve(root, relativePath);
    const target = resolve(output, relativePath);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(source, target);
  }

  return output;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : "";
if (invokedPath === fileURLToPath(import.meta.url)) {
  const output = await buildStaticSite();
  process.stdout.write("Built allowlisted static site into " + output + "\n");
}
