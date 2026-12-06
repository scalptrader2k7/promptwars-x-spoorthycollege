import { readFile } from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { BenchmarkResults } from "@/components/benchmark-results";
import { runSchema, type BenchmarkRun } from "@/lib/benchmark/contracts";
import { AppShell } from "@/components/app-shell";

export default async function BenchmarkPage() {
  let run: BenchmarkRun | null = null;
  try {
    const parsed = runSchema.safeParse(JSON.parse(await readFile(path.join(process.cwd(), "benchmark/results/public.json"), "utf8")));
    if (parsed.success && parsed.data.origin === "measured") run = parsed.data;
  } catch { /* Missing/unreadable results must never become fabricated claims. */ }
  return <AppShell active="benchmark"><header className="workspace-header"><div><h1>Detection benchmark</h1><p>Measured performance. Honest limitations.</p></div><span className="workspace-note">Read-only evaluation</span></header><main id="main-content"><BenchmarkResults run={run} /><p className="mt-6"><Link className="benchmark-back" href="/">Back to scanner</Link></p></main></AppShell>;
}
