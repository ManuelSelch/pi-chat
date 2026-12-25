import { chromium, type Browser, type Page } from "@playwright/test";
import { afterEach, beforeEach, expect, it } from "vitest";
import { BrowserSessionsDriver } from "../../infra/e2e/browser-sessions-driver.js";
import type { RuntimeAdapter } from "@manuelselch/pi-server";
import { TestWorld } from "../../infra/pi-chat/test-world.js";

let browser: Browser;
let page: Page;
let world: TestWorld;
let driver: BrowserSessionsDriver;
let created: RuntimeAdapter;
beforeEach(async () => {
  world = new TestWorld([], false, "primary");
  browser = await chromium.launch();
  page = await browser.newPage();
  driver = new BrowserSessionsDriver(page, world);
  await page.exposeFunction("createAt", async (path: string) => {
    const adapter = await world.factory.newSession(path);
    created = adapter;
    return { id: `public-${adapter.snapshot().sessionId}`, path: adapter.snapshot().sessionPath };
  });
  await page.exposeFunction("resumeAt", async (path: string) => {
    const adapter = await world.factory.openSession(path);
    return { id: `new-runtime-${adapter.snapshot().sessionId}`, cwd: adapter.snapshot().projectPath };
  });
  await page.setContent(`<main><section aria-label="Session activity"></section></main><nav aria-label="Sessions"></nav>
    <dialog aria-label="Quick switcher"><input aria-label="Search folders, worktrees, sessions and actions"><button>/ Actions</button><button role="option">Action: Open folder</button><button role="option">Action: New session</button></dialog>
    <dialog aria-label="Open server folder"><label>Server folder path<input></label><button aria-label="Go to path"></button><button>Open</button></dialog>
    <script>
    const nav = document.querySelector('nav');
    const quick = document.querySelector('[aria-label="Quick switcher"]');
    const picker = document.querySelector('[aria-label="Open server folder"]');
    window.renderSession = ({id, path}) => {
      document.querySelector('main').innerHTML = '<input aria-label="Message Pi">';
      for (const button of nav.querySelectorAll('button')) button.removeAttribute('aria-current');
      const row = document.createElement('div'); row.dataset.sessionId = id; if(path) row.dataset.sessionPath = path;
      row.innerHTML = '<button aria-label="Open Initial" aria-current="true">Initial</button>';
      row.firstChild.onclick = () => { for (const button of nav.querySelectorAll('button')) button.removeAttribute('aria-current'); row.firstChild.setAttribute('aria-current','true'); };
      nav.append(row);
    };
    document.body.onkeydown = event => { if(event.metaKey && event.key === 'o') { event.preventDefault(); quick.showModal(); } };
    quick.querySelector('[role="option"]').onclick = () => { quick.close(); picker.showModal(); };
    quick.querySelector('[role="option"]:last-child').onclick = async () => {
      quick.close(); window.renderSession(await window.createAt(${JSON.stringify(world.projectPath)}));
    };
    picker.querySelector('button:last-child').onclick = async () => {
      const value = await window.createAt(picker.querySelector('input').value); picker.close(); window.renderSession(value);
    };
    </script>`);
});
afterEach(async () => { await browser?.close(); await world?.dispose(); });

it("creates an independent Git checkout through the folder picker while reserving the script", async () => {
  const first = await driver.create({ responses: [] });
  const independent = await driver.createInIndependentRepository({ repositoryName: "separate-project", responses: [{ prompt: "Check", reply: "Independent" }] });
  await driver.shouldBeSelected(independent);
  expect(world.nextPrompt(created.snapshot().sessionId)).toBe("Check");
  await driver.switchTo(first);
  await driver.shouldBeSelected(first);
});

it("reopens a saved conversation via Later and replaces the handle's runtime identity", async () => {
  const handle = await driver.create({ responses: [{ prompt: "Save", reply: "Saved" }] });
  const previous = await page.locator('[aria-current="true"]').evaluate(node => (node.parentElement as HTMLElement).dataset.sessionId!);
  // Persist through the real runtime; the resume operation must reserve a fresh script.
  await created.prompt("Save");
  const rawId = created.snapshot().sessionId;
  expect(previous).not.toBe(rawId);
  const path = world.savedSessionPath(rawId);
  await page.locator(`[data-session-id=${JSON.stringify(previous)}]`).evaluate((row, path) => { (row as HTMLElement).dataset.sessionPath = path; }, path);
  await driver.rememberSavedSessions();
  await created.dispose();
  await page.evaluate(path => {
    const nav = document.querySelector('nav')!;
    nav.innerHTML = `<button aria-expanded="false">Later1</button><div data-session-path=${JSON.stringify(path)} hidden><button aria-label="Resume Initial">Initial</button></div>`;
    const later = nav.querySelector('button')!;
    const row = nav.querySelector('div')!;
    later.onclick = () => { later.setAttribute('aria-expanded', 'true'); row.hidden = false; };
    row.querySelector('button')!.onclick = async () => {
      const value = await (window as unknown as { resumeAt(path: string): Promise<{ id: string }> }).resumeAt(path);
      row.remove();
      (window as unknown as { renderSession(value: { id: string; path: string }): void }).renderSession({ ...value, path });
    };
  }, path);
  await driver.resumeSaved(handle);
  await driver.shouldBeSelected(handle);
  const selected = await page.locator('[aria-current="true"]').evaluate(node => (node.parentElement as HTMLElement).dataset.sessionId!);
  expect(selected).toBe(`new-runtime-${rawId}`);
  await driver.switchTo(handle);
});
