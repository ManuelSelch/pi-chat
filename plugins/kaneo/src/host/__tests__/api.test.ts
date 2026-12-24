import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer } from "node:http";
import { once } from "node:events";
import { z } from "zod";
import { createApi } from "../api.js";

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });
const schema = z.array(z.object({ id: z.string(), name: z.string() }));
describe("connection safety", () => {
  it("defers missing/invalid configuration failure until use", async () => {
    vi.stubEnv("KANEO_API_URL", ""); vi.stubEnv("KANEO_API_KEY", "");
    const api = createApi({});
    await expect(api.get("/workspace", schema)).rejects.toMatchObject({ code: "not-configured" });
  });
  it("uses only explicit options or server Kaneo environment variables", async () => {
    vi.stubEnv("KANEO_API_URL", "https://example.com/kaneo/api/"); vi.stubEnv("KANEO_API_KEY", "environment-key");
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json([]));
    await createApi({ fetch: fetcher }).get("/workspace", schema);
    expect(String(fetcher.mock.calls[0]?.[0])).toBe("https://example.com/kaneo/api/workspace");
    expect(fetcher.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: "Bearer environment-key" });
    expect(createApi({ apiUrl: "https://EXAMPLE.com:443/kaneo/", apiKey: "explicit" }).instance()).toBe("https://example.com/kaneo/api");
  });
  it.each(["", "/kaneo", "/kaneo/api"])("normalizes a long trailing slash run after %s", path => {
    const api = createApi({ apiUrl: `https://example.com${path}${"/".repeat(10_000)}`, apiKey: "key" });

    expect(api.instance()).toBe(`https://example.com${path.endsWith("/api") ? path : `${path}/api`}`);
  });
  it("aborts a stalled read and sanitizes the timeout", async () => {
    vi.useFakeTimers();
    const fetcher: typeof fetch = async (_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new Error("secret")), { once: true });
    });
    const read = createApi({ apiUrl: "https://example.com", apiKey: "secret", fetch: fetcher }).get("/workspace", schema);
    const assertion = expect(read).rejects.toMatchObject({ code: "timeout", message: "Kaneo read timed out. Retry when the service is available." });
    await vi.advanceTimersByTimeAsync(15_000);
    await assertion;
  });
  it.each([
    ["3", 3_000],
    ["Thu, 01 Jan 2026 00:00:07 GMT", 7_000],
    [null, 30_000],
    ["not a delay", 30_000],
  ] as const)("pauses all upstream requests after a 429 with Retry-After %s", async (header, delay) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("sensitive upstream message", { status: 429, headers: header === null ? {} : { "Retry-After": header } }))
      .mockResolvedValueOnce(Response.json([]));
    const api = createApi({ apiUrl: "https://example.com", apiKey: "secret", fetch: fetcher });

    await expect(api.get("/workspace", schema)).rejects.toMatchObject({ code: "http-429", message: expect.stringContaining(`${delay / 1000}s`) });
    await vi.advanceTimersByTimeAsync(delay - 1);
    await expect(api.get("/project", schema)).rejects.toMatchObject({ code: "http-429" });
    expect(fetcher).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(api.get("/project", schema)).resolves.toEqual([]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("never forwards the Bearer key to redirect destinations using actual fetch", async () => {
    let targetHits = 0;
    const target = createServer((_req, res) => { targetHits++; res.end("[]"); });
    target.listen(0, "127.0.0.1"); await once(target, "listening");
    const targetPort = (target.address() as { port: number }).port;
    const source = createServer((_req, res) => { res.writeHead(302, { Location: `http://127.0.0.1:${targetPort}/stolen` }); res.end(); });
    source.listen(0, "127.0.0.1"); await once(source, "listening");
    try {
      const port = (source.address() as { port: number }).port;
      await expect(createApi({ apiUrl: `http://127.0.0.1:${port}`, apiKey: "secret" }).get("/workspace", schema)).rejects.toMatchObject({ code: "network" });
      expect(targetHits).toBe(0);
    } finally { source.closeAllConnections(); target.closeAllConnections(); await Promise.all([new Promise<void>(r => source.close(() => r())), new Promise<void>(r => target.close(() => r()))]); }
  });
  it("classifies a malformed API response without reflecting its body", async () => {
    await expect(createApi({ apiUrl: "https://example.com", apiKey: "secret", fetch: async () => Response.json({ secret: "value" }) }).get("/workspace", schema)).rejects.toMatchObject({ code: "incompatible-api" });
  });
});
