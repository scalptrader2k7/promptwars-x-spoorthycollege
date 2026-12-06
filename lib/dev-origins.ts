import type { NetworkInterfaceInfo } from "node:os";

/** Exact addresses of this machine, never a wildcard or an arbitrary remote origin. */
export function localDevOrigins(interfaces: NodeJS.Dict<NetworkInterfaceInfo[]>) {
  return [...new Set([
    "127.0.0.1",
    "[::1]",
    ...Object.values(interfaces).flatMap(entries => (entries ?? [])
      .filter(entry => entry.family === "IPv4" && !entry.internal)
      .map(entry => entry.address)),
  ])];
}
