import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPlugin } from "../tests/helpers/plugin.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const plugin = await loadPlugin();
const failures = [];
const allowedCategories = ["Added", "Changed", "Deprecated", "Removed", "Fixed", "Security", "Migration"];

function fail(file, line, rule) {
  failures.push(file + (line ? ":" + line : "") + ": " + rule);
}

async function readText(rel) {
  const buffer = await readFile(path.join(root, rel));
  if (buffer.length >= 256 * 1024) fail(rel, 0, "file is 256 KiB or larger");
  const text = buffer.toString("utf8");
  if (text.charCodeAt(0) === 0xfeff) fail(rel, 1, "file has a BOM");
  return text;
}

function splitFrontMatter(text) {
  if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) return { meta: null, body: text, offset: 0 };
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!match) return { meta: null, body: text, offset: 0 };
  const meta = {};
  for (const rawLine of match[1].split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const index = line.indexOf(":");
    if (index < 0) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if (/^".*"$/.test(value) || /^'.*'$/.test(value)) value = value.slice(1, -1);
    meta[key] = value;
  }
  return { meta, body: text.slice(match[0].length), offset: match[0].split(/\r?\n/).length - 1 };
}

function checkReadme(rel, expectedLocale, translations) {
  return readText(rel).then((text) => {
    const { meta, body, offset } = splitFrontMatter(text);
    if (expectedLocale && (!meta || meta.locale !== expectedLocale)) fail(rel, 1, "front matter locale must be " + expectedLocale);
    if (translations && (!meta || meta["zh-CN"] !== "README.zh-CN.md")) {
      const translationLine = text.split(/\r?\n/).findIndex((line) => line.trim() === "zh-CN: README.zh-CN.md");
      if (translationLine < 0) fail(rel, 1, "translations must list zh-CN: README.zh-CN.md");
    }
    const lines = body.split(/\r?\n/);
    const first = lines.find((line) => line.trim() !== "");
    if (!first || !first.trim().startsWith("# ")) fail(rel, offset + 1, "body must start with a level-1 heading");
    if (/<[a-zA-Z/!]/.test(text)) fail(rel, 0, "README must not contain raw HTML");
    if (/!\[/.test(text)) fail(rel, 0, "README must not contain images");
  });
}

function checkChangelog(rel, expectedLocale, translations) {
  return readText(rel).then((text) => {
    const { meta, body } = splitFrontMatter(text);
    if (!meta) { fail(rel, 1, "front matter is required"); return; }
    if (meta.changelogVersion !== "1") fail(rel, 1, "changelogVersion must be 1");
    if (meta.plugin !== plugin.meta.key) fail(rel, 1, "plugin must equal meta.key");
    if (meta.version !== plugin.meta.version) fail(rel, 1, "version must equal meta.version");
    if (meta.locale !== expectedLocale) fail(rel, 1, "locale must be " + expectedLocale);
    if (translations && meta["zh-CN"] !== "CHANGELOG.zh-CN.md") fail(rel, 1, "translations must list zh-CN: CHANGELOG.zh-CN.md");
    const lines = body.split(/\r?\n/).filter((line) => line.trim() !== "");
    if (lines[0] !== "# Changelog") fail(rel, 0, "body must start with # Changelog");
    if (lines[1] !== "## [" + plugin.meta.version + "]") fail(rel, 0, "body must contain ## [" + plugin.meta.version + "]");
    if (/<[a-zA-Z/!]/.test(text)) fail(rel, 0, "changelog must not contain raw HTML");
    if (/!\[/.test(text)) fail(rel, 0, "changelog must not contain images");
    const categories = lines.filter((line) => line.startsWith("### ")).map((line) => line.slice(4));
    let last = -1;
    for (const category of categories) {
      const index = allowedCategories.indexOf(category);
      if (index < 0) fail(rel, 0, "unknown category " + category);
      else if (index < last) fail(rel, 0, "category order is wrong");
      last = Math.max(last, index);
    }
    if (!categories.some((category) => category !== "Migration")) fail(rel, 0, "at least one non-Migration category is required");
  });
}

const files = ["README.md", "README.zh-CN.md", "CHANGELOG.md", "CHANGELOG.zh-CN.md"].map((name) => "plugin/" + name);
for (const file of files) {
  try { await stat(path.join(root, file)); } catch { fail(file, 0, "file is missing next to plugin.js"); }
}
await checkReadme("plugin/README.md", null, true);
await checkReadme("plugin/README.zh-CN.md", "zh-CN", false);
await checkChangelog("plugin/CHANGELOG.md", "en", true);
await checkChangelog("plugin/CHANGELOG.zh-CN.md", "zh-CN", false);

if (failures.length > 0) {
  console.error("Release file check failed:");
  for (const failure of failures) console.error("- " + failure);
  process.exit(1);
}
console.log("Release file check passed: " + plugin.meta.key + " v" + plugin.meta.version + " README/CHANGELOG layout is valid.");