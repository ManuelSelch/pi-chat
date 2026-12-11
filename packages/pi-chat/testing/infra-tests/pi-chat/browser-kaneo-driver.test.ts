import { chromium, type Browser, type Page } from "@playwright/test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BrowserKaneoDriver } from "../../infra/e2e/browser-kaneo-driver.js";
import { KaneoHttpFixture } from "../../infra/pi-chat/fixtures/kaneo-http-fixture.js";

let browser: Browser;
let page: Page;
let driver: BrowserKaneoDriver;
let fixture: KaneoHttpFixture;
beforeEach(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
  fixture = new KaneoHttpFixture();
  driver = new BrowserKaneoDriver(page, fixture, () => fixture.start());
});
afterEach(async () => { await browser?.close(); await fixture?.dispose(); });
async function render(content: string) {
  await page.setContent(`<aside aria-label="Side panel"><section role="region" aria-label="Tasks">${content}</section></aside>`);
}

it("captures traffic only for explicitly prepared Kaneo scenarios and installs listeners once", async () => {
  const on = vi.spyOn(page, "on");
  const scoped = new BrowserKaneoDriver(page, fixture, () => fixture.start());
  expect(on).not.toHaveBeenCalled();
  await scoped.prepareService();
  expect(on.mock.calls.map(([event]) => event)).toContain("response");
  const registrations = on.mock.calls.length;
  await scoped.prepareService();
  expect(on).toHaveBeenCalledTimes(registrations);
});

it("contains assertions permit extra rows while exact/search assertions reject stale visible tickets", async () => {
  await render('<button>PIC-42 Bring Kaneo into the workspace</button><button>STU-18 Collect prepared material</button><button hidden>PIC-44 Hidden task</button>');
  await driver.shouldShowTasks(["PIC-42"]);
  await driver.shouldShowOnlyTasks(["PIC-42", "STU-18"]);
  await expect(driver.shouldShowSearchResults(["PIC-42"])).rejects.toThrow();
  await page.getByRole("button", { name: /STU-18/ }).evaluate(node => node.remove());
  await driver.shouldShowSearchResults(["PIC-42"]);
}, 15_000);

it("checks group counts and expansion independently of task row presence", async () => {
  await render('<button aria-expanded="true">Todo (2)</button><button aria-expanded="false" onclick="this.setAttribute(\'aria-expanded\', \'true\')">Backlog (2)</button>');
  await driver.shouldHaveGroup("Todo", 2, true);
  await driver.shouldHaveGroup("Backlog", 2, false);
  await driver.toggleGroup("Backlog");
  await driver.shouldHaveGroup("Backlog", 2, true);
});

it("asserts mapping from the gear dialog and closes it without saving", async () => {
  await render('<button aria-label="Repository mapping settings" onclick="document.querySelector(\'dialog\').showModal()">Settings</button>');
  await page.locator("body").evaluate(body => body.insertAdjacentHTML("beforeend", '<dialog aria-label="Repository project"><label>Workspace<input role="combobox" value="Personal"></label><label>Kaneo project<input role="combobox" value="StudioPilot"></label><button onclick="this.closest(\'dialog\').close()">Cancel</button><button onclick="throw new Error(\'Assertion must not save\')">Save</button></dialog>'));
  await driver.shouldHaveProject("StudioPilot");
  expect(await page.getByRole("dialog", { name: "Repository project" }).isVisible()).toBe(false);
});

it("requires description, every criterion and the comment author/content in the same article", async () => {
  await render('<h2>Bring Kaneo into the workspace</h2><p>In progress</p><p>Assignee: Manuel</p><p>Browse project tasks beside the conversation.</p><ul><li>One project mapping per repository, including all worktrees.</li><li>Show Todo, In progress, In review and Backlog.</li></ul><article hidden><span>Manuel</span><p>Keep it compact. Backlog can stay collapsed until I need it.</p></article>');
  await driver.shouldShowDetails({ title: "Bring Kaneo into the workspace", status: "In progress", assignee: "Manuel", description: "Browse project tasks beside the conversation.", criteria: ["One project mapping per repository, including all worktrees.", "Show Todo, In progress, In review and Backlog."] });
  await page.locator("article").evaluate(node => node.removeAttribute("hidden"));
  await driver.shouldShowComment("Manuel", "Keep it compact. Backlog can stay collapsed until I need it.");
});

it("rejects browser-direct upstream traffic even if the host requests were authenticated reads", async () => {
  await driver.prepareService();
  await fetch(`${fixture.apiUrl}/workspace`, { headers: { authorization: `Bearer ${fixture.apiKey}` } });
  await driver.shouldUseReadOnlyHostConnection();
  await page.goto(`${fixture.apiUrl}/workspace`);
  await expect(driver.shouldUseReadOnlyHostConnection()).rejects.toThrow();
});
