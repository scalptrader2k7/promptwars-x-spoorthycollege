// @vitest-environment node
import { expect, it } from "vitest";
import { readBoundedBody } from "../lib/bounded-body";

it("cancels a body that stalls rather than waiting indefinitely", async () => {
  let canceled = false;
  const stream = new ReadableStream<Uint8Array>({ cancel() { canceled = true; } });
  const request = new Request("http://localhost/test", { method: "POST", body: stream, duplex: "half" } as RequestInit & { duplex: string });
  await expect(readBoundedBody(request, 10, 5)).rejects.toMatchObject({ status: 408 });
  expect(canceled).toBe(true);
});
it("counts multiple chunks and cancels as soon as the byte budget is exceeded", async () => {
  let canceled = false;
  const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array(6)); c.enqueue(new Uint8Array(6)); }, cancel() { canceled = true; } });
  await expect(readBoundedBody(new Response(stream), 10)).rejects.toMatchObject({ status: 413 });
  expect(canceled).toBe(true);
});
it("accepts a body exactly at the inclusive byte boundary", async () => {
  expect(await readBoundedBody(new Response(new Uint8Array([1, 2, 3])), 3)).toEqual(new Uint8Array([1, 2, 3]));
});
