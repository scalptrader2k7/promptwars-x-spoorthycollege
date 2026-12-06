import nextEnv from "@next/env";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
const secrets = [process.env.GEMINI_API_KEY, process.env.SAFE_BROWSING_API_KEY].filter(Boolean);
let checked = 0, matches = 0;
for (const directory of ["benchmark/results", "benchmark"]) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !(directory.endsWith("results") ? /\.(json|csv)$/.test(entry.name) : /\.log$/.test(entry.name))) continue;
    const bytes = await readFile(path.join(directory, entry.name));
    // Windows PowerShell redirection can produce UTF-16 logs.
    const text = bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.subarray(2).toString("utf16le") : bytes.toString("utf8");
    checked++;
    if (secrets.some(s => text.includes(s) || text.includes(JSON.stringify(s).slice(1, -1)))) matches++;
  }
}
console.log(JSON.stringify({ generatedFilesChecked: checked, configuredSecretsChecked: secrets.length, filesContainingSecrets: matches }));
if (!checked || matches) process.exitCode = 1;
