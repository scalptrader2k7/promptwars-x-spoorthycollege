// @vitest-environment node
import protobuf from "protobufjs";
import { describe, expect, it, vi } from "vitest";
import { createSafeBrowsingProvider } from "../lib/server/safe-browsing-provider";
import { decodeSearchHashesResponse, MAX_REPUTATION_RESPONSE_BYTES } from "../lib/server/safe-browsing-protobuf";
import { urlHashes } from "../lib/server/safe-browsing-url";

// Independently parsed fixture schema with official field numbers; numeric enums permit future values.
const fixtureType = protobuf.parse(`syntax = "proto3";
message Duration { int64 seconds = 1; int32 nanos = 2; }
message Detail { int32 threat_type = 1; repeated int32 attributes = 2 [packed=true]; }
message Hash { bytes full_hash = 1; repeated Detail full_hash_details = 2; }
message Response { repeated Hash full_hashes = 1; Duration cache_duration = 2; }
`).root.lookupType("Response");
const url = "https://example.com/";
const full = Buffer.from(urlHashes(url)[0]!.full, "base64");
const encode = (body: object) => fixtureType.encode(fixtureType.fromObject(body)).finish();
const fixture = (seconds = 300, nanos = 0, details: object[] = [], hash = full) => encode({ cacheDuration: { seconds, nanos }, fullHashes: details.length ? [{ fullHash: hash, fullHashDetails: details }] : [] });
const binary = (bytes: Uint8Array, type = "application/x-protobuf") => new Response(new Uint8Array(bytes), { headers: { "content-type": type } });
const make = (fetcher: typeof fetch, now = () => Date.now()) => createSafeBrowsingProvider({ apiKey: () => "synthetic", enabled: () => true, fetch: fetcher, now });

describe("schema-based Safe Browsing protobuf decoding", () => {
  it("decodes the hand-authored empty result and 300-second Duration wire fixture", async () => {
    const bytes = new Uint8Array([0x12, 0x03, 0x08, 0xac, 0x02]);
    expect(decodeSearchHashesResponse(bytes)).toEqual({ cacheDuration: "300s", fullHashes: [] });
    const result = await make(async () => binary(bytes), () => 1_000).check([url]);
    expect(result.results[0]?.status).toBe("no_known_match"); expect(result.results[0]?.validUntil).toBe(301_000);
  });
  it("matches exact hashes with multiple threat details and ignores non-enforceable attributes", async () => {
    const bytes = fixture(300, 0, [{ threatType: 1 }, { threatType: 2 }, { threatType: 3, attributes: [1] }]);
    const result = await make(async () => binary(bytes)).check([url]);
    expect(result.results[0]?.status).toBe("threat_match"); expect(result.results[0]?.threatTypes).toEqual(["MALWARE", "SOCIAL_ENGINEERING"]);
  });
  it("does not classify a four-byte prefix collision as an exact threat", async () => {
    const collision = Buffer.from(full); collision[31] = collision[31]! ^ 1;
    const result = await make(async () => binary(fixture(300, 0, [{ threatType: 1 }], collision))).check([url]);
    expect(result.results[0]?.status).toBe("no_known_match");
  });
  it.each([0, 99, -1])("ignores unknown/unspecified numeric threat enum %s", async threatType => {
    const result = await make(async () => binary(fixture(300, 0, [{ threatType }]))).check([url]);
    expect(result.results[0]?.status).toBe("no_known_match");
  });
  it.each([[0], [1], [2], [99], [-1]].map(attributes => ({ attributes })))("disregards details with non-enforceable/unknown attributes $attributes", async ({ attributes }) => {
    const result = await make(async () => binary(fixture(300, 0, [{ threatType: 1, attributes }]))).check([url]);
    expect(result.results[0]?.status).toBe("no_known_match");
  });
  it.each([
    [0x98, 0x06, 0x01], [0x99, 0x06, 0, 0, 0, 0, 0, 0, 0, 0],
    [0x9a, 0x06, 0x02, 0x08, 0x01], [0x9d, 0x06, 0, 0, 0, 0],
  ].map(field => ({ field })))("skips bounded unknown varint/fixed/length-delimited fields %#", async ({ field }) => {
    const bytes = Buffer.concat([fixture(), Buffer.from(field)]);
    expect((await make(async () => binary(bytes)).check([url])).results[0]?.status).toBe("no_known_match");
  });
  it("rejects every truncated prefix of a positive response without caching reassurance", async () => {
    const bytes = fixture(300, 0, [{ threatType: 1 }]);
    for (let length = 0; length < bytes.length; length++) {
      const result = await make(async () => binary(bytes.slice(0, length))).check([url]);
      expect(result.results[0]?.status, `cut ${length}`).toBe("provider_unavailable");
    }
  });
  it.each([
    [0], [0x12, 0xff, 0xff, 0xff, 0xff, 0x7f], [0x10, 1], [0x12, 0x02, 0x08, 0x80],
    [0x12, 0x01, 0], [0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x80, 0x02],
    [0x0b, 0x0c], [0x0f],
  ].map(values => ({ values })))("rejects malformed tags/wires/lengths/varints %#", async ({ values }) => {
    expect((await make(async () => binary(new Uint8Array(values))).check([url])).check.status).toBe("provider_unavailable");
  });
  it.each([0, 4, 31, 33])("rejects full-hash length %s", async length => {
    const bytes = fixture(300, 0, [{ threatType: 1 }], Buffer.alloc(length));
    expect((await make(async () => binary(bytes)).check([url])).check.status).toBe("provider_unavailable");
  });
  it.each([[-1, 0], [0, -1], [0, 1_000_000_000], [315_576_000_001, 0]])("rejects invalid Duration seconds/nanos %j", async (seconds, nanos) => {
    expect((await make(async () => binary(fixture(seconds, nanos))).check([url])).check.status).toBe("provider_unavailable");
  });
  it("rejects missing duration, duplicate singular messages and excessive repeated details", async () => {
    for (const bytes of [encode({}), Buffer.concat([fixture(), fixture()]), fixture(300, 0, Array.from({ length: 21 }, () => ({ threatType: 1 })))]) {
      expect((await make(async () => binary(bytes)).check([url])).check.status).toBe("provider_unavailable");
    }
  });
  it("rejects enum overflow instead of truncating it into a known threat value", async () => {
    const detail = protobuf.Writer.create().uint32(8).uint64("4294967297").finish();
    const hash = protobuf.Writer.create().uint32(10).bytes(full).uint32(18).bytes(detail).finish();
    const bytes = Buffer.concat([protobuf.Writer.create().uint32(10).bytes(hash).finish(), fixture()]);
    expect((await make(async () => binary(bytes)).check([url])).check.status).toBe("provider_unavailable");
  });
  it("rejects nanosecond overflow before an int32 decoder could wrap it to zero", async () => {
    const duration = protobuf.Writer.create().uint32(16).uint64("4294967296").finish();
    const bytes = protobuf.Writer.create().uint32(18).bytes(duration).finish();
    expect((await make(async () => binary(bytes)).check([url])).check.status).toBe("provider_unavailable");
  });
  it("preserves fractional Duration and rounds freshness down to milliseconds", async () => {
    expect(decodeSearchHashesResponse(fixture(2, 500_000_001))).toMatchObject({ cacheDuration: "2.500000001s" });
    const result = await make(async () => binary(fixture(2, 500_000_001)), () => 1_000).check([url]);
    expect(result.results[0]?.validUntil).toBe(3_500);
  });
  it.each([false, true])("caches every queried prefix, including negative results, with response-specific expiry: threat=%s", async threat => {
    let time = 1_000; let seconds = 2;
    const fetcher = vi.fn<typeof fetch>(async () => binary(fixture(seconds, 500_000_000, threat ? [{ threatType: 1 }] : [])));
    const p = make(fetcher, () => time);
    const first = await p.check([url, "https://example.org/"]);
    expect(first.results.every(r => r.validUntil === 3_500)).toBe(true);
    time = 3_000; await p.check([url, "https://example.org/"]); expect(fetcher).toHaveBeenCalledTimes(1);
    time = 3_501; seconds = 7; const next = await p.check([url, "https://example.org/"]);
    expect(fetcher).toHaveBeenCalledTimes(2); expect(next.results.every(r => r.validUntil === 11_001)).toBe(true);
  });
  it("rejects oversized binary before decoding and never caches failed responses", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => binary(new Uint8Array(MAX_REPUTATION_RESPONSE_BYTES + 1)));
    const p = make(fetcher); await p.check([url]); const result = await p.check([url]);
    expect(result.check.status).toBe("provider_unavailable"); expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each(["text/html", "application/octet-stream", "text/plain"])("rejects unexpected response media %s", async type => {
    expect((await make(async () => binary(fixture(), type)).check([url])).check.status).toBe("provider_unavailable");
  });
  it("accepts the protobuf media type with parameters and enforces the input cap in the decoder", async () => {
    expect((await make(async () => binary(fixture(), "application/protobuf; charset=binary")).check([url])).results[0]?.status).toBe("no_known_match");
    expect(() => decodeSearchHashesResponse(new Uint8Array(MAX_REPUTATION_RESPONSE_BYTES + 1))).toThrow();
  });
});
