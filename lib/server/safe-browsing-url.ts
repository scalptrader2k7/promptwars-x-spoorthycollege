import "server-only";
import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { getDomain } from "tldts";

function unescapeRepeated(value: string): string {
  // Operate on bytes, including non-UTF8 percent-escapes, not decodeURIComponent.
  let current = Buffer.from(value, "utf8").toString("latin1");
  for (let i = 0; i <= value.length; i++) {
    const next = current.replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
    if (next === current) return current;
    current = next;
  }
  throw new Error("canonicalization_limit");
}
const escapeBytes = (value: string) => Array.from(value, c => {
  const code = c.charCodeAt(0);
  return code <= 32 || code >= 127 || c === "#" || c === "%" ? `%${code.toString(16).toUpperCase().padStart(2, "0")}` : c;
}).join("");

function normalizeIp(host: string): string {
  if (!host.startsWith("[")) return host;
  const sides = host.slice(1, -1).split("::");
  const left = sides[0] ? sides[0].split(":") : [];
  const right = sides[1] ? sides[1].split(":") : [];
  const words = (sides.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left).map(s => parseInt(s, 16));
  const mapped = words.slice(0, 5).every(w => w === 0) && words[5] === 0xffff;
  const nat64 = words[0] === 0x64 && words[1] === 0xff9b && words.slice(2, 6).every(w => w === 0);
  return mapped || nat64 ? [words[6]! >> 8, words[6]! & 255, words[7]! >> 8, words[7]! & 255].join(".") : host;
}

export function canonicalizeForSafeBrowsing(raw: string): { host: string; path: string; query: string; canonical: string } | null {
  if (raw.length > 2_048) return null;
  try {
    const cleaned = raw.replace(/[\t\r\n]/g, "").trim();
    if (!/^https?:\/\//i.test(cleaned)) return null;
    const withoutFragment = cleaned.split("#")[0]!;
    const decoded = unescapeRepeated(withoutFragment);
    const match = decoded.match(/^(https?):\/\/([^/?]+)([^?]*)(\?.*)?$/i);
    if (!match) return null;
    let authority = match[2]!.split("@").at(-1)!;
    if (!authority.startsWith("[")) {
      const [host, port] = authority.split(":");
      authority = host!.replace(/^\.+|\.+$/g, "").replace(/\.{2,}/g, ".") + (port ? `:${port}` : "");
    }
    const hostUrl = new URL(`http://${Buffer.from(authority, "latin1").toString("utf8")}/`);
    if (hostUrl.username || hostUrl.password || hostUrl.pathname !== "/") return null;
    const host = normalizeIp(hostUrl.hostname.toLowerCase());
    const rawPath = match[3] || "/";
    const segments: string[] = [];
    for (const part of rawPath.split("/")) {
      if (!part || part === ".") continue;
      if (part === "..") segments.pop(); else segments.push(part);
    }
    const trailing = /(?:\/|\/\.|\/\.\.)$/.test(rawPath);
    const path = escapeBytes("/" + segments.join("/") + (trailing && segments.length ? "/" : ""));
    const query = escapeBytes(match[4] ?? "");
    return { host, path, query, canonical: `${match[1]!.toLowerCase()}://${host}${path}${query}` };
  } catch { return null; }
}

export function safeBrowsingExpressions(raw: string): string[] {
  const canonical = canonicalizeForSafeBrowsing(raw);
  if (!canonical) return [];
  const { host, path, query } = canonical;
  const hosts = new Set([host]);
  if (!isIP(host.replace(/^\[|\]$/g, ""))) {
    const registered = getDomain(host, { allowPrivateDomains: true });
    if (registered) {
      const labels = host.split(".");
      const baseLength = registered.split(".").length;
      for (let count = baseLength; count < Math.min(labels.length, baseLength + 4); count++) hosts.add(labels.slice(-count).join("."));
    }
  }
  const paths = new Set([path + query, path]);
  // At most four directory prefixes, including root, and two full-path variants.
  paths.add("/");
  for (let i = 1, count = 1; i < path.length && count < 4; i++) {
    if (path[i] === "/") { paths.add(path.slice(0, i + 1)); count++; }
  }
  return [...hosts].flatMap(h => [...paths].map(p => h + p)).slice(0, 30);
}

export function urlHashes(raw: string): Array<{ full: string; prefix: string }> {
  return safeBrowsingExpressions(raw).map(expression => {
    const bytes = createHash("sha256").update(expression).digest();
    return { full: bytes.toString("base64"), prefix: bytes.subarray(0, 4).toString("base64") };
  });
}

/** Minimize data even though this adapter transmits only truncated hashes. */
export function isSensitiveDestination(raw: string): boolean {
  try {
    const url = new URL(raw);
    if (url.username || url.password || [...url.searchParams.keys()].some(k => /token|code|key|auth|session|password|email|phone|otp|pin/i.test(k))) return true;
    const canonical = canonicalizeForSafeBrowsing(raw);
    if (!canonical) return true;
    const host = canonical.host;
    if (!host.includes(".") && !host.startsWith("[")) return true;
    if (/(?:^|\.)(?:localhost|local|internal)$/.test(host)) return true;
    if (isIP(host.replace(/^\[|\]$/g, "")) === 6) return /^\[(?:::1|::|f[cd]|fe[89ab])/i.test(host);
    return /^(?:0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host);
  } catch { return true; }
}
