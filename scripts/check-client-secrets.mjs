import nextEnv from "@next/env";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
const secrets = [process.env.GEMINI_API_KEY, process.env.SAFE_BROWSING_API_KEY].filter(Boolean);
let checked = 0;
let matches = 0;
async function inspect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) await inspect(target);
    else if (/\.(js|map)$/.test(entry.name)) {
      checked++;
      const content = await readFile(target, "utf8");
      if (secrets.some(secret => content.includes(secret) || content.includes(JSON.stringify(secret).slice(1, -1)))) matches++;
    }
  }
}
await inspect(path.resolve(".next/static"));
console.log(JSON.stringify({ clientAssetsChecked: checked, configuredProviderSecretsChecked: secrets.length, filesContainingSecrets: matches }));
if (!checked || matches) process.exitCode = 1;
