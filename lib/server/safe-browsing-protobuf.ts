import "server-only";
import protobuf from "protobufjs/light";

export const MAX_REPUTATION_RESPONSE_BYTES = 512_000;
// Wire-compatible projection of Google's Apache-2.0 schema (no service/HTTP annotations):
// https://github.com/googleapis/googleapis/blob/master/google/security/safebrowsing/v5/safebrowsing.proto
// Duration: https://github.com/protocolbuffers/protobuf/blob/main/src/google/protobuf/duration.proto
const root = protobuf.Root.fromJSON({ nested: {
  SearchHashesResponse: { fields: { fullHashes: { rule: "repeated", type: "FullHash", id: 1 }, cacheDuration: { type: "Duration", id: 2 } } },
  FullHash: { fields: { fullHash: { type: "bytes", id: 1 }, fullHashDetails: { rule: "repeated", type: "FullHashDetail", id: 2 } } },
  FullHashDetail: { fields: { threatType: { type: "ThreatType", id: 1 }, attributes: { rule: "repeated", type: "ThreatAttribute", id: 2, options: { packed: true } } } },
  Duration: { fields: { seconds: { type: "int64", id: 1 }, nanos: { type: "int32", id: 2 } } },
  ThreatType: { values: { THREAT_TYPE_UNSPECIFIED: 0, MALWARE: 1, SOCIAL_ENGINEERING: 2, UNWANTED_SOFTWARE: 3, POTENTIALLY_HARMFUL_APPLICATION: 4 } },
  ThreatAttribute: { values: { THREAT_ATTRIBUTE_UNSPECIFIED: 0, CANARY: 1, FRAME_ONLY: 2 } },
} });
const responseType = root.lookupType("SearchHashesResponse");
const threats = root.lookupEnum("ThreatType").valuesById;
const attributes = root.lookupEnum("ThreatAttribute").valuesById;

type Kind = "response" | "hash" | "detail" | "duration";
const isInt32WireValue = (value: bigint) => value <= 2_147_483_647n || value >= 18_446_744_071_562_067_968n;
type Rule = { wires: number[]; child?: Kind; max: number; bytes?: number; packed?: boolean };
const rules: Record<Kind, Record<number, Rule>> = {
  response: { 1: { wires: [2], child: "hash", max: 2_000 }, 2: { wires: [2], child: "duration", max: 1 } },
  hash: { 1: { wires: [2], bytes: 32, max: 1 }, 2: { wires: [2], child: "detail", max: 20 } },
  detail: { 1: { wires: [0], max: 1 }, 2: { wires: [0, 2], packed: true, max: 20 } },
  duration: { 1: { wires: [0], max: 1 }, 2: { wires: [0], max: 1 } },
};

/** Validate frame boundaries/wire types/counts before allocating decoded arrays. Unknown fields are skipped. */
function validateWire(bytes: Uint8Array, kind: Kind, depth = 0): void {
  if (depth > 8) throw new Error("protobuf_depth_limit");
  let position = 0;
  const counts = new Map<number, number>();
  const uint64 = (): bigint => {
    let value = 0n;
    for (let i = 0; i < 10; i++) {
      if (position >= bytes.length) throw new Error("truncated_varint");
      const byte = bytes[position++]!;
      if (i === 9 && byte > 1) throw new Error("invalid_varint");
      value |= BigInt(byte & 127) << BigInt(7 * i);
      if (byte < 128) return value;
    }
    throw new Error("invalid_varint");
  };
  const advance = (length: number) => {
    if (!Number.isSafeInteger(length) || length < 0 || position + length > bytes.length) throw new Error("truncated_field");
    const start = position; position += length; return bytes.subarray(start, position);
  };
  while (position < bytes.length) {
    const tag = uint64();
    if (tag > 0xffff_ffffn || tag >> 3n === 0n) throw new Error("invalid_field_tag");
    const field = Number(tag >> 3n); const wire = Number(tag & 7n);
    const rule = rules[kind][field];
    const count = (counts.get(field) ?? 0) + 1; counts.set(field, count);
    if (rule && (!rule.wires.includes(wire) || count > rule.max)) throw new Error("invalid_known_field");
    if (wire === 0) {
      const value = uint64();
      if (kind === "duration" && rule && value > (field === 1 ? 315_576_000_000n : 999_999_999n)) throw new Error("invalid_cache_duration");
      if (kind === "detail" && rule && !isInt32WireValue(value)) throw new Error("invalid_enum_range");
      continue;
    }
    if (wire === 1) { advance(8); continue; }
    if (wire === 5) { advance(4); continue; }
    // Proto3's current schema uses no groups. Unknown legacy group wire types fail closed.
    if (wire !== 2) throw new Error("unsupported_wire_type");
    const value = advance(Number(uint64()));
    if (rule?.bytes !== undefined && value.length !== rule.bytes) throw new Error("invalid_full_hash_length");
    if (rule?.child) validateWire(value, rule.child, depth + 1);
    if (rule?.packed) {
      let packedPosition = 0; let items = 0;
      while (packedPosition < value.length) {
        let ended = false; let numeric = 0n;
        for (let i = 0; i < 10; i++) {
          const b = value[packedPosition++];
          if (b === undefined || (i === 9 && b > 1)) throw new Error("truncated_packed_enum");
          numeric |= BigInt(b & 127) << BigInt(7 * i);
          if (b < 128) { ended = true; break; }
        }
        if (!ended || ++items > 20 || !isInt32WireValue(numeric)) throw new Error("invalid_packed_enum");
      }
    }
  }
}

export function decodeSearchHashesResponse(bytes: Uint8Array): unknown {
  if (bytes.length > MAX_REPUTATION_RESPONSE_BYTES) throw new Error("protobuf_size_limit");
  validateWire(bytes, "response");
  const decoded = responseType.decode(bytes);
  // No defaults for messages: a missing Duration is not a valid negative result.
  const value = responseType.toObject(decoded, { longs: String, enums: Number, bytes: String }) as {
    cacheDuration?: { seconds?: string; nanos?: number };
    fullHashes?: Array<{ fullHash?: string; fullHashDetails?: Array<{ threatType?: number; attributes?: number[] }> }>;
  };
  if (!value.cacheDuration) throw new Error("missing_cache_duration");
  const seconds = BigInt(value.cacheDuration.seconds ?? "0");
  const nanos = value.cacheDuration.nanos ?? 0;
  if (seconds < 0n || seconds > 315_576_000_000n || !Number.isInteger(nanos) || nanos < 0 || nanos > 999_999_999) throw new Error("invalid_cache_duration");
  const fraction = nanos ? `.${String(nanos).padStart(9, "0").replace(/0+$/, "")}` : "";
  return { cacheDuration: `${seconds}${fraction}s`, fullHashes: (value.fullHashes ?? []).map(h => ({
    fullHash: h.fullHash ?? "",
    fullHashDetails: (h.fullHashDetails ?? []).map(detail => ({
      threatType: threats[detail.threatType ?? 0] ?? "UNKNOWN_THREAT_TYPE",
      attributes: (detail.attributes ?? []).map(a => attributes[a] ?? "UNKNOWN_THREAT_ATTRIBUTE"),
    })),
  })) };
}
