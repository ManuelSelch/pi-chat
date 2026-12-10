// Diagnostic only: run from packages/pi-chat after an uninstrumented build.
// npx tsx ../../scripts/measure-journeys.ts [--local-catalogue] [--local-catalogue-only] [--real-scale] [--output=path.json]
// --real-scale-only omits the small-fixture runs. --local-catalogue-only runs no browser.
// Local modes read real history; all browser mutations still target TestWorld's temporary sessions/repository.
import { chromium, expect, type Page } from "@playwright/test";
import { performance, monitorEventLoopDelay } from "node:perf_hooks";
import { writeFile, stat, readFile, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpus, platform, arch, tmpdir } from "node:os";
import { PiChatBrowserDriver } from "../packages/pi-chat/testing/infra/e2e/pi-chat-browser-driver.js";
import { worktreeCommandFixture } from "../packages/pi-chat/testing/infra/pi-chat/fixtures/worktree-command-fixture.js";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { TestWorld } from "../packages/pi-chat/testing/infra/pi-chat/test-world.js";
import { ProjectSessionService } from "../packages/pi-server/dist/projects/project-session-service.js";
import { PiSessionStore, readLatestSessionNameInfo } from "../packages/pi-server/dist/projects/pi-session-store.js";
import { WorktreeDiscovery } from "../packages/pi-server/dist/projects/worktree-discovery.js";
import { ProjectMetadataStore } from "../packages/pi-server/dist/projects/project-metadata-store.js";

const samples: { journey: string; ms: number; details?: unknown }[] = [];
const wireRuns: unknown[] = [];
interface BrowserProbe {
  inputs: number[];
  longTasks: { start: number; ms: number }[];
  events: { name: string; delayMs: number; durationMs: number }[];
  firstHomeMs: number;
}
declare global { interface Window { journeyProbe: BrowserProbe } }
async function measure<T>(journey: string, action: () => Promise<T>): Promise<T> {
  const start = performance.now();
  const result = await action();
  samples.push({ journey, ms: performance.now() - start });
  return result;
}
function distribution(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return { n: sorted.length, median: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.max(0, Math.ceil(sorted.length * .95) - 1)], max: sorted.at(-1) };
}

// Read-only: no real session is opened, archived, renamed or created.
// Record only aggregate counts/timings, never session content or paths.
async function localCatalogue() {
  // Copy archive/removal state; keep all derived-cache writes out of real storage.
  const root = await mkdtemp(join(tmpdir(), "pi-catalogue-measure-"));
  try {
    const metadata = new ProjectMetadataStore(join(root, "projects.json"));
    await writeFile(metadata.path, JSON.stringify(await new ProjectMetadataStore().read()), { mode: 0o600 });
    await scanLocalCatalogue(metadata);
  } finally { await rm(root, { recursive: true, force: true }); }
}

async function scanLocalCatalogue(metadata: ProjectMetadataStore) {
  for (let run = 0; run < 3; run++) {
    const loop = monitorEventLoopDelay({ resolution: 10 });
    loop.enable();
    const rows: { stage: string; ms: number }[] = [];
    const discovery = new WorktreeDiscovery();
    let records: Awaited<ReturnType<PiSessionStore["listAll"]>> = [];
    // Wrap the prototype so the default shared index (and production read
    // pattern) is measured, without a second diagnostic cache.
    const listAll = PiSessionStore.prototype.listAll;
    PiSessionStore.prototype.listAll = async function (this: PiSessionStore) {
      const start = performance.now();
      const result = await listAll.call(this);
      rows.push({ stage: "session-list", ms: performance.now() - start });
      records = result;
      return result;
    };
    const discover = discovery.forDirectory.bind(discovery);
    discovery.forDirectory = async path => {
      const start = performance.now();
      const result = await discover(path);
      rows.push({ stage: "git-discovery", ms: performance.now() - start });
      return result;
    };
    const service = new ProjectSessionService(undefined, undefined, discovery, metadata);
    const start = performance.now();
    let catalogue: Awaited<ReturnType<ProjectSessionService["catalogue"]>>;
    try { catalogue = await service.catalogue(); }
    finally { PiSessionStore.prototype.listAll = listAll; }
    const total = performance.now() - start;
    loop.disable();
    const gitRows = rows.filter(row => row.stage === "git-discovery");
    samples.push({ journey: "local-catalogue-full-scan", ms: total, details: {
      run, sessionIndex: run === 0 ? "cold" : "restart-warm", sessions: records.length, projects: catalogue.projects.length,
      sessionListMs: rows.find(row => row.stage === "session-list")?.ms,
      gitCalls: gitRows.length, gitTotalMs: gitRows.reduce((sum, row) => sum + row.ms, 0),
      gitWorstMs: Math.max(0, ...gitRows.map(row => row.ms)),
      eventLoopMaxMs: loop.max / 1e6,
    } });
    const nameStart = performance.now();
    for (const record of records) await readLatestSessionNameInfo(record.path);
    samples.push({ journey: "local-name-provenance-pass", ms: performance.now() - nameStart });
    const sizes = await Promise.all(records.map(record => stat(record.path).then(info => info.size).catch(() => 0)));
    samples.push({ journey: "local-catalogue-metadata-refresh", ms: await (async () => {
      const start = performance.now();
      await service.catalogue(undefined, { metadataOnly: true });
      return performance.now() - start;
    })(), details: { transcriptBytes: sizes.reduce((a, b) => a + b, 0) } });
    await measure("local-catalogue-same-service-refresh", () => service.catalogue());
  }
}

async function installBrowserProbe(page: Page) {
  await page.addInitScript(() => {
    const probe: BrowserProbe = { inputs: [], longTasks: [], events: [], firstHomeMs: 0 };
    window.journeyProbe = probe;
    new PerformanceObserver(list => {
      probe.longTasks.push(...list.getEntries().map(entry => ({ start: entry.startTime, ms: entry.duration })));
    }).observe({ type: "longtask", buffered: true });
    new PerformanceObserver(list => {
      probe.events.push(...list.getEntries().map(entry => {
        const event = entry as PerformanceEventTiming;
        return { name: event.name, delayMs: event.processingStart - event.startTime, durationMs: event.duration };
      }));
    }).observe({ type: "event", buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
    document.addEventListener("input", event => {
      if (!(event.target instanceof HTMLTextAreaElement)) return;
      const start = performance.now();
      // Next animation-frame opportunity, not a claim of actual painted pixels.
      requestAnimationFrame(() => probe.inputs.push(performance.now() - start));
    }, true);
    const observer = new MutationObserver(() => {
      if (!document.querySelector('[aria-label="Search sessions and projects"]')) return;
      probe.firstHomeMs = performance.now();
      observer.disconnect();
    });
    observer.observe(document, { childList: true, subtree: true });
  });
}
async function typing(page: Page, app: PiChatBrowserDriver, journey: string) {
  await app.chat.editDraft("");
  const composer = page.getByRole("textbox", { name: "Message Pi", exact: true });
  await composer.focus();
  await page.evaluate(() => {
    const probe = window.journeyProbe;
    probe.inputs = []; probe.events = [];
  });
  await measure(journey + "-automation-wall", () => composer.pressSequentially("Please investigate the performance of this conversation and explain the results.", { delay: 10 }));
  await app.chat.shouldHaveDraft("Please investigate the performance of this conversation and explain the results.");
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const probe = await page.evaluate(() => window.journeyProbe);
  samples.push({ journey: journey + "-input-to-raf", ms: distribution(probe.inputs).median ?? 0, details: {
    ...distribution(probe.inputs), eventTimingsOver16Ms: probe.events,
    domNodes: await page.locator("*").count(),
  } });
  await app.chat.editDraft("");
}

async function browserJourneys(realScale = false) {
  const prefix = realScale ? "real-scale-" : "";
  const originalList = TestWorld.prototype.listSessions;
  let realRecordCount = Number.POSITIVE_INFINITY;
  if (realScale) TestWorld.prototype.listSessions = async function () {
    const records = await SessionManager.listAll();
    realRecordCount = records.length;
    return [...records, ...await originalList.call(this)];
  };
  const browser = await chromium.launch({ headless: true });
  try {
    for (let run = 0; run < (realScale ? 3 : 5); run++) {
      realRecordCount = Number.POSITIVE_INFINITY;
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const page = await context.newPage();
      await installBrowserProbe(page);
      let catalogueReceived = 0;
      const started = performance.now();
      const pending = new Map<string, { method: string; start: number }>();
      const wire: unknown[] = [];
      page.on("websocket", socket => {
        socket.on("framesent", frame => {
          const message = JSON.parse(String(frame.payload));
          if (message.requestId) pending.set(message.requestId, { method: message.method, start: performance.now() });
        });
        socket.on("framereceived", frame => {
          const message = JSON.parse(String(frame.payload));
          if (message.event === "project.list.changed") {
            wire.push({ event: message.event, atMs: performance.now() - started, projects: message.data.catalogue.projects.length });
            if (!catalogueReceived && Number.isFinite(realRecordCount)) catalogueReceived = performance.now();
          }
          const request = pending.get(message.requestId ?? message.data?.requestId);
          if (request && (message.type === "response" || message.event === "operation.finished")) wire.push({
            method: request.method, event: message.type === "response" ? "response" : message.event,
            atMs: performance.now() - started, ms: performance.now() - request.start, ok: message.ok,
          });
        });
      });
      let app: PiChatBrowserDriver | undefined;
      try {
        app = await measure(prefix + "isolated-driver-start-including-networkidle", () => PiChatBrowserDriver.start(page, {
          projectName: "command-repository", projectBranch: "main", extensions: [worktreeCommandFixture],
        }));
        const initial = await page.evaluate(() => ({
          homeMs: window.journeyProbe.firstHomeMs,
          longTasks: window.journeyProbe.longTasks,
          jsBytes: (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter(entry => entry.initiatorType === "script").reduce((sum, entry) => sum + entry.decodedBodySize, 0),
        }));
        samples.push({ journey: prefix + "isolated-navigation-to-home", ms: initial.homeMs, details: initial });
        if (realScale) {
          await expect.poll(() => catalogueReceived, { timeout: 90000 }).toBeGreaterThan(0);
          const browserNow = await page.evaluate(() => performance.now());
          samples.push({ journey: "real-scale-navigation-to-catalogue-received-upper-bound", ms: browserNow });
          await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        }
        await measure(prefix + "isolated-session-create-driver", () => app!.sessions.create({ responses: [{ prompt: "Benchmark conversation", reply: "Ready" }] }));
        await typing(page, app, prefix + "composer-empty");
        await app.chat.sendPrompt("Benchmark conversation");
        await app.chat.shouldShowAssistantReply("Ready");
        await measure(prefix + "isolated-quick-switcher-open-driver", () => app!.quickOpen.open());
        await app.quickOpen.close();
        await measure(prefix + "isolated-archive-to-home-driver", async () => {
          await app!.inbox.archiveCurrent();
          await app!.inbox.shouldShowHome();
        });
        await app.sessions.create({ responses: [] });
        await measure(prefix + "isolated-worktree-command-to-sidebar-driver", async () => {
          await app!.chat.sendPrompt("/worktree create feature/new-checkout");
          await app!.inbox.shouldShowWorktreeSession("command-repository", "feature/new-checkout");
        });
        await measure(prefix + "isolated-worktree-switcher-visible-driver", async () => {
          await app!.quickOpen.open();
          await app!.quickOpen.shouldShowWorktreeSession("command-repository", "feature/new-checkout");
        });
        await app.quickOpen.close();
        if (run === 0 && !realScale) {
          const responses = Array.from({ length: 20 }, (_, i) => ({
            prompt: `Explain module ${i}`,
            reply: `Module ${i}\n\n` + Array.from({ length: 15 }, (_, j) => `### Section ${j}\n\nSome **formatted** explanation with a [link](https://example.invalid).\n\n\`\`\`typescript\nexport const value${j} = ${j};\n\`\`\``).join("\n\n"),
          }));
          await app.sessions.create({ responses });
          for (const response of responses) {
            await app.chat.sendPrompt(response.prompt);
            await expect(page.getByRole("main").getByText(response.reply.split("\n")[0]!, { exact: true })).toBeVisible();
            await app.chat.shouldBeIdle();
          }
          await typing(page, app, "composer-20-rich-turns");
        }
        wireRuns.push({ realScale, run, ...(realScale ? { localSessionCount: realRecordCount } : {}), wire, longTasks: await page.evaluate(() => window.journeyProbe.longTasks) });
      } finally {
        await app?.dispose();
        await context.close();
      }
    }
  } finally {
    await browser.close();
    TestWorld.prototype.listSessions = originalList;
  }
}

const localOnly = process.argv.includes("--local-catalogue-only");
if (localOnly || process.argv.includes("--local-catalogue")) await localCatalogue();
if (!localOnly && !process.argv.includes("--real-scale-only")) await browserJourneys();
if (!localOnly && (process.argv.includes("--real-scale") || process.argv.includes("--real-scale-only"))) await browserJourneys(true);
const report = {
  measurementScriptSha256: createHash("sha256").update(await readFile(new URL(import.meta.url))).digest("hex"),
  implementationSha256: Object.fromEntries(await Promise.all([
    "project-session-service.js", "pi-session-store.js", "session-index.js", "session-transcript.js",
  ].map(async file => [file, createHash("sha256").update(await readFile(new URL(`../packages/pi-server/dist/projects/${file}`, import.meta.url))).digest("hex")]))),
  revision: execFileSync("/usr/bin/git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  dirty: execFileSync("/usr/bin/git", ["status", "--porcelain"], { encoding: "utf8" }).trim(),
  environment: { node: process.version, platform: platform(), arch: arch(), cpu: cpus()[0]?.model, logicalCpus: cpus().length },
  notes: ["Production assets; no browser coverage or CPU throttling.", "Browser fixtures use real Pi sessions and scripted model replies; not the user's installed extensions.", "Fresh browser context per run; OS filesystem cache is not flushed.", "Driver timings include Playwright actions/assertion polling, and are not pure backend latency.", "Three/five samples are exploratory; p95 is effectively the maximum, not a stable tail estimate.", "Local catalogue reads real history and a temporary copy of metadata; derived session-index writes are temporary. Local paths and contents are omitted.", "Direct catalogue runs share a temporary session index across recreated services: first cold, then restart-warm. Browser contexts/fixture metadata directories remain fresh per run."],
  summary: Object.fromEntries([...new Set(samples.map(sample => sample.journey))].map(journey => [journey, distribution(samples.filter(sample => sample.journey === journey).map(sample => sample.ms))])),
  samples, wireRuns,
};
const output = process.argv.find(arg => arg.startsWith("--output="))?.slice(9);
if (output) await writeFile(output, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report, null, 2));
