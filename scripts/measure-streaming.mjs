// Diagnostic only. Run at workspace root after the Pi build suite:
// node scripts/measure-streaming.mjs --output=/tmp/streaming.json
// --assets=... compares another uninstrumented build; --repetitions=3 is default.
import { chromium } from "@playwright/test";
import { createPiServer } from "../packages/pi-server/dist/index.js";
import { FakeRuntimeAdapter } from "../packages/pi-server/dist/testing/index.js";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { cpus, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { performance } from "node:perf_hooks";

const option = (name, fallback) => process.argv.find(arg => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? fallback;
const assets = resolve(option("assets", "packages/pi-chat/dist/web"));
const output = option("output", "") || join(await mkdtemp(join(tmpdir(), "pi-streaming-results-")), "streaming.json");
console.log(`Writing streaming evidence to ${output}`);
const repetitions = Number(option("repetitions", "3"));
if (!Number.isSafeInteger(repetitions) || repetitions < 1) throw new Error("Positive integer repetitions required");
const rich = "### Streaming example\n\nSome **important reasoning** with `inline code`, a [reference](https://example.com), and a list.\n\n- First observation\n- Second observation\n\n```typescript\nconst result = items.map(item => item.value * 2);\nconsole.log(result);\n```\n\n";
const prefix = rich.repeat(Math.ceil(16000 / rich.length));
const cases = [
  { name: "idle", rate: 0, prefix: "" },
  { name: "short-plain-20hz", rate: 20, prefix: "", plain: true },
  { name: "rich16k-20hz", rate: 20, prefix },
  { name: "rich16k-50hz", rate: 50, prefix },
  { name: "rich16k-100hz", rate: 100, prefix },
  { name: "rich16k-background", rate: 100, prefix, background: true },
];
const index = await readFile(join(assets, "index.html"), "utf8");
const entry = index.match(/src="([^"]+\.js)"/)?.[1];
if (!entry) throw new Error("Missing production script entry");
const evidence = {
  sourceRevision: execFileSync("/usr/bin/git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  dirty: !!execFileSync("/usr/bin/git", ["status", "--porcelain"], { encoding: "utf8" }).trim(),
  entrySha256: createHash("sha256").update(await readFile(join(assets, entry.replace(/^\//, "")))).digest("hex"),
  scriptSha256: createHash("sha256").update(await readFile(new URL(import.meta.url))).digest("hex"),
  environment: { cpu: cpus()[0].model, node: process.version },
  method: "Synthetic runtime, real Server/SDK/production Chat; 16-character chunks for 4s; renderer CDP metrics; no model, real history, screenshot or persistent server",
  limitations: "Small catalogue and empty previous transcript; repeated rich Markdown/code; no thermal, mobile, input latency or provider chunk-rate measurement. Main-thread TaskDuration is not total machine CPU. Explicit assets may differ from dirty source.",
  rows: [],
};
const browser = await chromium.launch({ headless: true });
const metric = (result, key) => result.metrics.find(item => item.name === key)?.value ?? 0;
try {
  for (let rep = 0; rep < repetitions; rep++) {
    for (const sample of rep % 2 ? [...cases].reverse() : cases) {
      const directory = await mkdtemp(join(tmpdir(), "pi-streaming-"));
      const runtime = new FakeRuntimeAdapter("stream-benchmark");
      const initial = runtime.snapshot();
      const listeners = new Set();
      let running = false;
      runtime.snapshot = () => ({ ...initial, projectPath: directory, sessionName: "Streaming benchmark", isStreaming: running });
      runtime.subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
      const emit = event => { for (const listener of listeners) listener(event); };
      let server;
      let context;
      try {
        server = await createPiServer({ runtime, staticDirectory: assets, catalogue: {
          lister: { listAll: async () => [] }, discovery: { forDirectory: async () => undefined },
          metadataFile: join(directory, "projects.json"), homeDirectory: null,
        } });
        await new Promise(resolveListen => server.httpServer.listen(0, "127.0.0.1", resolveListen));
        context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", error => errors.push(String(error)));
        await page.addInitScript(() => {
          window.streamProbe = { frames: [], wire: 0, bytes: 0, active: false };
          const Original = window.WebSocket;
          window.WebSocket = class extends Original {
            constructor(...args) {
              super(...args);
              this.addEventListener("message", event => {
                if (!window.streamProbe.active) return;
                window.streamProbe.wire++;
                window.streamProbe.bytes += event.data.length;
              });
            }
          };
          let last = 0;
          const frame = timestamp => {
            if (window.streamProbe.active && last) window.streamProbe.frames.push(timestamp - last);
            last = timestamp;
            requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        });
        await page.goto(`http://127.0.0.1:${server.httpServer.address().port}`, { waitUntil: "networkidle" });
        if (!sample.background) {
          await page.getByRole("button", { name: /Streaming benchmark/ }).first().click();
          await page.getByRole("textbox", { name: "Message Pi", exact: true }).waitFor();
        }
        if (sample.rate) {
          running = true;
          emit({ type: "runtimeStatus", status: "running" });
          emit({ type: "assistantDelta", runId: "bench", delta: sample.prefix || "Starting. " });
        }
        await new Promise(wait => setTimeout(wait, 700));
        const cdp = await context.newCDPSession(page);
        await cdp.send("Performance.enable");
        const before = await cdp.send("Performance.getMetrics");
        await page.evaluate(() => { window.streamProbe.active = true; });
        const started = performance.now();
        let sourceChunks = 0;
        let serverEmitMs = 0;
        const source = (sample.plain ? "word plain text. " : rich).repeat(100);
        await new Promise(done => {
          const timer = setInterval(() => {
            if (sample.rate) {
              const offset = (sourceChunks * 16) % source.length;
              const start = performance.now();
              emit({ type: "assistantDelta", runId: "bench", delta: source.slice(offset, offset + 16) });
              serverEmitMs += performance.now() - start;
              sourceChunks++;
            }
            if (performance.now() - started >= 4000) { clearInterval(timer); done(); }
          }, sample.rate ? 1000 / sample.rate : 10);
        });
        // Include queued browser work, not just the source's emission interval.
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        const wallMs = performance.now() - started;
        const after = await cdp.send("Performance.getMetrics");
        const probe = await page.evaluate(() => { window.streamProbe.active = false; return window.streamProbe; });
        const frames = probe.frames.sort((a, b) => a - b);
        const row = { case: sample.name, rep, wallMs, sourceChunks, receivedFrames: probe.wire, wireBytes: probe.bytes, serverEmitMs,
          rendererTaskMs: (metric(after, "TaskDuration") - metric(before, "TaskDuration")) * 1000,
          rendererScriptMs: (metric(after, "ScriptDuration") - metric(before, "ScriptDuration")) * 1000,
          layoutMs: (metric(after, "LayoutDuration") - metric(before, "LayoutDuration")) * 1000,
          rafP95Ms: frames[Math.ceil(frames.length * .95) - 1], rafMaxMs: frames.at(-1), errors };
        if (errors.length || probe.wire !== sourceChunks) throw new Error(`Incomplete sample: ${JSON.stringify(row)}`);
        evidence.rows.push(row);
        console.log(JSON.stringify(row));
        await writeFile(output, JSON.stringify(evidence, null, 2) + "\n");
      } finally {
        await context?.close();
        await server?.close();
        await rm(directory, { recursive: true, force: true });
      }
    }
  }
} finally { await browser.close(); }
