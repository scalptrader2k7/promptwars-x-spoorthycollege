import { readFile, writeFile, mkdir, rename, open, unlink } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { datasetSchema, runSchema, type BenchmarkRun } from "../lib/benchmark/contracts";
import { evaluateRules, evaluateShared } from "../lib/benchmark/evaluate";
import { emptyMeasurement } from "../lib/benchmark/metrics";
import { sanitizedRun, summarize, toCsv } from "../lib/benchmark/serialize";
import { createGeminiProvider } from "../lib/server/gemini-provider";
import { DEFAULT_GEMINI_MODEL } from "../lib/gemini";

const sha = (v: string | Buffer) => createHash("sha256").update(v).digest("hex");
const root = path.resolve("benchmark");
const out = path.join(root, "results");
const MIN_REQUEST_GAP_MS = 6_667;
// The frozen policy is no-retry. Read historical attempt counts unchanged,
// but never issue a second attempt when producing new measurements.
const MAX_ATTEMPTS_PER_CASE = 1;
const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const value = (name: string, fallback: string) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1] ?? ""; };
async function atomic(name: string, content: string) {
  const target = path.join(out, name);
  await writeFile(`${target}.tmp`, content, "utf8");
  await rename(`${target}.tmp`, target);
}
async function main() {
  if (flag("--help")) {
    console.log("npm run benchmark -- [--live --max-requests N] [--pilot] [--resume] [--concurrency 1] [--interval-ms N]\nDefault is rules-only. --live explicitly consents to sending frozen synthetic cases through the configured Gemini adapter. Request budget is a TOTAL per saved run, including historical retries. Live calls are sequential and spaced at least 6667ms apart (at most 10 per minute). The frozen policy permits no automatic retries; any provider failure stops execution. Resume never retries previously failed/interrupted cases. Pilot IDs are fixed in code.");
    return;
  }
  const allowed = new Set(["--live", "--max-requests", "--pilot", "--resume", "--concurrency", "--interval-ms"]);
  const values = new Set(["--max-requests", "--concurrency", "--interval-ms"]);
  for (let i = 0; i < args.length; i++) { if (!allowed.has(args[i]!)) throw new Error("Unknown CLI option"); if (values.has(args[i]!)) i++; }
  const live = flag("--live");
  const budget = Number(value("--max-requests", "0"));
  const concurrency = Number(value("--concurrency", "1"));
  const interval = Number(value("--interval-ms", String(MIN_REQUEST_GAP_MS)));
  if (!Number.isInteger(budget) || budget < 0 || budget > 100 || ![1, 2].includes(concurrency) || !Number.isInteger(interval) || interval < MIN_REQUEST_GAP_MS || interval > 60000) throw new Error("Invalid budget/concurrency/interval");
  if (live && (!budget || !process.env.GEMINI_API_KEY)) throw new Error("Live execution requires explicit nonzero budget and configured Gemini key");
  if (live && (concurrency !== 1 || interval < MIN_REQUEST_GAP_MS)) throw new Error("Live execution requires concurrency 1 and an interval of at least 6667ms");
  const bytes = await readFile(path.join(root, "dataset.json"));
  const dataset = datasetSchema.parse(JSON.parse(bytes.toString("utf8")));
  const policyBytes = await readFile(path.join(root, "policy.json"));
  const policy = JSON.parse(policyBytes.toString("utf8"));
  const manifest = JSON.parse(await readFile(path.join(root, "frozen-manifest.json"), "utf8")) as { datasetSha256: string; policySha256: string; detectorFiles: Record<string, string> };
  if (sha(bytes) !== manifest.datasetSha256 || sha(policyBytes) !== manifest.policySha256 || policy.positiveScoreThreshold !== 15 || policy.safeBrowsing !== false) throw new Error("Frozen dataset/policy checksum mismatch");
  for (const [file, checksum] of Object.entries(manifest.detectorFiles)) if (sha(await readFile(path.resolve(file))) !== checksum) throw new Error(`Frozen detector changed: ${file}`);
  const detectorSha256 = sha(JSON.stringify(manifest.detectorFiles));
  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  if (!/^[a-z0-9][a-z0-9._/-]{0,119}$/.test(model)) throw new Error("Invalid configured model identifier");
  await mkdir(out, { recursive: true });
  const lock = await open(path.join(out, ".lock"), "wx");
  try {
    let run: BenchmarkRun;
    let saved: string | null = null;
    try { saved = await readFile(path.join(out, "results.json"), "utf8"); } catch (e) { if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e; }
    if (saved !== null && !flag("--resume")) throw new Error("Results already exist; use --resume. Existing measurements will not be overwritten");
    if (saved !== null) {
      run = runSchema.parse(JSON.parse(saved));
      if (run.datasetSha256 !== manifest.datasetSha256 || run.policySha256 !== manifest.policySha256 || run.detectorSha256 !== detectorSha256 || run.model !== model || run.origin !== "measured" || run.rows.length !== dataset.cases.length) throw new Error("Resume provenance mismatch");
      for (const c of dataset.cases) {
        const row = run.rows.find(r => r.id === c.id);
        if (!row || row.expected !== c.expected || row.category !== c.category || row.language !== c.language) throw new Error("Resume case metadata mismatch");
      }
    } else {
      const now = new Date().toISOString();
      run = runSchema.parse({ formatVersion: 1, datasetVersion: dataset.version, datasetSha256: manifest.datasetSha256, policySha256: manifest.policySha256, detectorSha256, model, threshold: 15, origin: "measured", createdAt: now, updatedAt: now, rows: dataset.cases.map(evaluateRules) });
    }
    async function persist() {
      run.updatedAt = new Date().toISOString();
      const clean = sanitizedRun(run);
      const json = JSON.stringify(clean, null, 2) + "\n";
      // Guard against accidental future serialization of configured credential values.
      for (const key of [process.env.GEMINI_API_KEY, process.env.SAFE_BROWSING_API_KEY].filter((v): v is string => Boolean(v))) if (json.includes(key)) throw new Error("Credential detected in output; refusing to write");
      await atomic("results.json", json);
      await atomic("results.csv", toCsv(clean));
      await atomic("summary.json", JSON.stringify(summarize(clean), null, 2) + "\n");
      await atomic("public.json", json);
    }
    await persist();
    const pilotIds = new Set(["S001", "S009", "S014", "S024", "S050", "L001", "L006", "L017", "L023", "A001"]);
    const pending = dataset.cases.filter(c => (!flag("--pilot") || pilotIds.has(c.id)) && run.rows.find(r => r.id === c.id)?.providerStatus === "not_requested");
    let requests = run.rows.reduce((n, r) => n + (r.providerAttempts ?? r.providerRequests), 0);
    let stop = false;
    let lastRequestStart = Date.parse(run.updatedAt);
    const provider = createGeminiProvider();
    if (live) {
      for (const c of pending) {
        if (requests >= budget || stop) break;
        const rowIndex = run.rows.findIndex(r => r.id === c.id);
        let attempts = 0;
        while (attempts < MAX_ATTEMPTS_PER_CASE && requests < budget && !stop) {
          const waitMs = Math.max(0, interval - (Date.now() - lastRequestStart));
          if (waitMs) await new Promise(resolve => setTimeout(resolve, waitMs));
          if (requests >= budget) break;

          attempts++;
          requests++;
          const row = run.rows[rowIndex]!;
          Object.assign(row, { providerRequests: 1, providerAttempts: attempts, providerStatus: "interrupted", providerError: "interrupted", gemini: emptyMeasurement("error"), hybrid: emptyMeasurement("error") });
          await persist(); // Reserve each attempt before dispatch so a crash cannot retry it.
          lastRequestStart = Date.now();

          const result = await evaluateShared(c, row, provider);
          result.providerRequests = 1;
          result.providerAttempts = attempts;
          run.rows[rowIndex] = result;
          if (result.providerStatus === "completed") {
            await persist();
            console.log(`${result.id}: completed; ${requests}/${budget} provider requests reserved`);
            break;
          }

          const error = result.providerError ?? "invalid_or_unavailable";
          const retryable = ["timeout", "invalid_or_unavailable"].includes(error);
          const hasRetry = retryable && attempts < MAX_ATTEMPTS_PER_CASE && requests < budget;
          if (hasRetry) {
            result.providerStatus = "interrupted";
            await persist();
            continue;
          }

          result.providerStatus = "error";
          await persist();
          console.log(`${result.id}: error (${error}); ${requests}/${budget} provider requests reserved`);
          stop = true;
        }
      }
    }
    console.log(JSON.stringify({ status: run.rows.every(r => r.providerStatus === "completed") ? "complete" : "incomplete", ...summarize(run) }, null, 2));
  } finally { await lock.close(); await unlink(path.join(out, ".lock")); }
}
main().catch(() => { console.error("Benchmark stopped: invalid configuration, frozen provenance, existing run/lock, output validation or filesystem failure. No raw upstream error or credential is logged. See --help."); process.exitCode = 1; });
