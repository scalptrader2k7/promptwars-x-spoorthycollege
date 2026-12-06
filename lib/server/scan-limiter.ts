import "server-only";

/** Instance-wide token window and concurrency bound. No IPs or scan data are retained. */
export function createScanLimiter(options: { concurrency?: number; perMinute?: number; now?: () => number } = {}) {
  const now = options.now ?? Date.now;
  let windowStart = now(); let used = 0; let active = 0;
  return () => {
    if (now() - windowStart >= 60_000) { windowStart = now(); used = 0; }
    if (active >= (options.concurrency ?? 4) || used >= (options.perMinute ?? 30)) return null;
    used++; active++;
    let released = false;
    return () => { if (!released) { active--; released = true; } };
  };
}
export const acquireScanSlot = createScanLimiter();
