import { afterEach, describe, expect, it, vi } from "vitest";
import { getFirebaseAdminConfig, verifyBearerToken } from "../lib/firebase-admin";
import { getFirebaseClientConfig, isFirebaseClientConfigured } from "../lib/firebase-client";

describe("Firebase configuration boundaries", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns null cleanly when client or admin Firebase env vars are unset", () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "");
    vi.stubEnv("FIREBASE_PROJECT_ID", "");

    expect(getFirebaseClientConfig()).toBeNull();
    expect(isFirebaseClientConfigured()).toBe(false);
    expect(getFirebaseAdminConfig()).toBeNull();
  });

  it("rejects missing or malformed Authorization headers safely", async () => {
    expect(await verifyBearerToken(null)).toBeNull();
    expect(await verifyBearerToken("Basic abc")).toBeNull();
    expect(await verifyBearerToken("Bearer ")).toBeNull();
  });
});
