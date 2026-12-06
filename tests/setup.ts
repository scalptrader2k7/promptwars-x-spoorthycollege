import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Next.js enforces server-only import boundaries in builds; provider unit tests run in Node.
vi.mock("server-only", () => ({}));

afterEach(() => {
  cleanup();
});
