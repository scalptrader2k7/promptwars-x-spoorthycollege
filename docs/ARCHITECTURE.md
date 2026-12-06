# Architecture & Data Flow

## High-Level Flow

```text
Browser UI (components/workspace-shell.tsx)
  -> client Zod pre-check
  -> POST /api/analyze (lib/api-guard.ts: content-type, byte cap, JSON, Zod)
  -> lib/gemini.ts (@google/genai structured JSON) OR lib/fallback.ts
  -> validated AnalyzeResponse rendered in UI
```

## Google Services Integration

| Service | File(s) | Purpose |
| --- | --- | --- |
| Gemini API (`@google/genai`) | `lib/gemini.ts`, `app/api/analyze/route.ts` | Server-only structured JSON generation with `responseJsonSchema`, timeout, and Zod output validation. |
| Firebase Web SDK | `lib/firebase-client.ts` | Optional lazy-initialized Auth and Firestore client helpers. |
| Firebase Admin SDK | `lib/firebase-admin.ts` | Optional server-side Bearer token verification and Firestore Admin access. |
| Health Readiness | `app/api/health/route.ts` | Reports configuration readiness of Gemini and Firebase without leaking secrets. |
