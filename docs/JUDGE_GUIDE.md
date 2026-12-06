# Judge Guide & Requirement Matrix (Template)

Update this table as soon as the hackathon problem statement is announced so reviewers can verify every requirement in under 60 seconds.

## 60-Second Evaluation Path

1. Start the app (`npm run dev`) or open the deployed URL.
2. Click **Load Demo Input** to populate sample data (works with or without API keys).
3. Click **Run Structured Analysis** and verify structured output, processing mode badge, and disclaimer.
4. Run `npm run check` to verify lint, typecheck, unit/accessibility tests, and production build.

## Evaluation Criteria Coverage

| Criterion | Evidence in Repository |
| --- | --- |
| Code Quality | Strict TypeScript (`tsconfig.json`), ESLint (`eslint.config.mjs`), decoupled `lib/` modules |
| Security | `lib/api-guard.ts`, `next.config.ts` headers, `.env.example` secret separation |
| Efficiency | Single AI SDK (`@google/genai`), 12s timeout, zero-network fallback (`lib/fallback.ts`) |
| Testing | `tests/*.test.ts(x)` (Vitest + RTL + axe-core) and `e2e/home.spec.ts` (Playwright + axe) |
| Accessibility | Skip link (`app/layout.tsx`), native `<dialog>` (`components/accessible-dialog.tsx`), `axe-core` tests |
| Google Services | `lib/gemini.ts` (`@google/genai`), `lib/firebase-client.ts`, `lib/firebase-admin.ts` |
| Problem Alignment | *(Fill in requirement-to-file mappings after prompt release)* |
