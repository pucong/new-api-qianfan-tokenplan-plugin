import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
export const repoRoot = path.resolve(here, "../..");
export const pluginDir = path.join(repoRoot, "plugins/qianfan-tokenplan");
export const pluginPath = path.join(pluginDir, "1.0.0/plugin.js");
export const schemaPath = path.join(repoRoot, "tests/contract/v1.schema.json");

export async function loadPlugin(options = {}) {
  const suffix = options.fresh ? "?t=" + Date.now() : "";
  return await import(pathToFileURL(pluginPath).href + suffix);
}

export async function readPluginSource() {
  return await readFile(pluginPath, "utf8");
}
