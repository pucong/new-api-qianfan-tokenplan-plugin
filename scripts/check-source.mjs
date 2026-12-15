import { stat, readFile } from "node:fs/promises";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { loadPlugin, pluginPath, readPluginSource, schemaPath } from "../tests/helpers/plugin.mjs";

const problems = [];
const source = await readPluginSource();
const info = await stat(pluginPath);
if (info.size >= 1024 * 1024) problems.push("plugin.js is " + info.size + " bytes; New API rejects sources of 1 MiB or more");
if (/^\s*import\s/m.test(source)) problems.push("plugin.js must not use import");
if (/\brequire\s*\(/.test(source)) problems.push("plugin.js must not use require");
if (/\butils\.fetch\s*\(/.test(source)) problems.push("plugin.js must not call utils.fetch");
if (/\bfetch\s*\(/.test(source)) problems.push("plugin.js must not call fetch directly");
if (/\beval\s*\(/.test(source)) problems.push("plugin.js must not use eval");
if (/new\s+Function/.test(source)) problems.push("plugin.js must not use new Function");
if (/process\.env/.test(source)) problems.push("plugin.js must not read process.env");

const plugin = await loadPlugin({ fresh: true });
for (const name of ["convertRequest", "convertResponse", "convertStreamEvent", "prepareRequest", "checkKey"]) {
  if (typeof plugin[name] !== "function") problems.push("missing export " + name);
}

const schema = JSON.parse(await readFile(schemaPath, "utf8"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
const validate = ajv.compile(schema);
if (!validate(JSON.parse(JSON.stringify(plugin.meta)))) {
  problems.push("meta does not match v1.schema.json: " + JSON.stringify(validate.errors));
}

if (problems.length > 0) {
  console.error("Source check failed:");
  for (const problem of problems) console.error("- " + problem);
  process.exit(1);
}
console.log("Source check passed: " + plugin.meta.key + " v" + plugin.meta.version + ", " + info.size + " bytes, " + plugin.meta.models.length + " models, " + plugin.meta.relay.length + " routes.");
