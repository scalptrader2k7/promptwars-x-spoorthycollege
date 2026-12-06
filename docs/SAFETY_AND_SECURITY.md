# Security & Safety Boundaries

- **Server-only secrets:** `GEMINI_API_KEY`, `FIREBASE_CLIENT_EMAIL`, and `FIREBASE_PRIVATE_KEY` are never prefixed with `NEXT_PUBLIC_` and never sent to the client bundle.
- **Input/output validation:** `lib/api-guard.ts` enforces `application/json` (`415`), body size caps via `request.text()` (`413`), JSON parsing (`400`), and `.strict()` Zod schemas (`400`). Rejected requests never echo user input.
- **AI output validation:** Every Gemini response is parsed and validated against `analysisResultSchema` before leaving the server. Any timeout, missing key, or invalid JSON triggers `lib/fallback.ts`.
- **HTTP security headers:** `next.config.ts` sets `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`.
