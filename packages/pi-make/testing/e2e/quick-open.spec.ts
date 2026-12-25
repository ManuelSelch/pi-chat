import { expect, test } from "../infra/e2e/fixtures.js";
import { PiChatBrowserDriver } from "../infra/e2e/pi-chat-browser-driver.js";

test("Home Enter does not create a chat; an explicit session opens a blank transcript", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page, {});
  try {
    await app.home.shouldBeVisible();
    await page.locator("body").press("Enter");
    await app.home.shouldBeVisible();

    await page.locator("body").press("Meta+o");
    const switcher = page.getByRole("dialog", { name: "Quick switcher" });
    const search = switcher.getByRole("textbox", { name: "Search folders, worktrees, sessions and actions" });
    await expect(search).toBeFocused();
    await search.press("Enter");
    await expect(switcher).toBeVisible();
    await search.press("Escape");
    await app.home.shouldBeVisible();

    await app.sessions.create({ responses: [{ prompt: "Hello", reply: "Ready" }] });
    await expect(page.getByRole("main").getByRole("heading")).toHaveCount(0);
    await expect(page.getByText("A minimal local chat powered by your Pi session.")).toHaveCount(0);
    await app.chat.sendPrompt("Hello");
    await app.chat.shouldShowAssistantReply("Ready");
  } finally {
    await app.dispose();
  }
});

test("opening Quick Switcher on a phone replaces the Sessions drawer", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page, {});
  try {
    await app.browser.setViewport(390);
    const drawer = page.getByRole("dialog", { name: "Sessions" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: "Close sessions" }).press("Meta+o");

    const switcher = page.getByRole("dialog", { name: "Quick switcher" });
    await expect(switcher.getByRole("textbox")).toBeFocused();
    await expect(drawer).toBeHidden();
    await switcher.getByRole("button", { name: "/ Actions", exact: true }).click();
    await expect(switcher.getByRole("option", { name: /^Action: New session/ })).toBeVisible();
  } finally {
    await app.dispose();
  }
});

test("shares session actions between composer and quickswitcher", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page, {});
  try {
    await app.sessions.create({ responses: [{ prompt: "Hello", reply: "Ready" }] });
    await app.chat.sendPrompt("Hello");
    await app.chat.shouldShowAssistantReply("Ready");
    const composer = page.getByRole("textbox", { name: "Message Pi" });
    await composer.fill("/");
    const commands = page.getByRole("listbox", { name: "Commands" });
    for (const name of ["New session", "Close Session", "Archive Session", "Open folder…", "Settings"]) {
      await expect(commands.getByRole("option", { name: new RegExp(name) })).toBeVisible();
    }
    await composer.press("Escape");
    await composer.fill("");
    await composer.press("Meta+o");
    const switcher = page.getByRole("dialog");
    await switcher.getByRole("button", { name: "/ Actions", exact: true }).click();
    for (const name of ["New session", "Close Session", "Archive Session", "Open folder…", "Settings"]) {
      await expect(switcher.getByRole("option", { name: new RegExp(`Action: ${name}`) })).toBeVisible();
    }
    await switcher.getByRole("option", { name: /Action: Close Session/ }).click();
    await app.home.shouldBeVisible();
    await expect(switcher).toBeHidden();
    await page.locator("body").press("Meta+o");
    await expect(switcher.getByRole("textbox", { name: "Search folders, worktrees, sessions and actions" })).toBeFocused();
    await switcher.getByRole("button", { name: "/ Actions", exact: true }).click();
    await expect(switcher.getByRole("option", { name: /Action: Close Session/ })).toHaveCount(0);
    await expect(switcher.getByRole("option", { name: /Action: Archive Session/ })).toHaveCount(0);
    await expect(switcher.getByRole("option", { name: /Action: New session/ })).toBeVisible();
  } finally {
    await app.dispose();
  }
});

test("lists Close Session, Later and Archive Session in Inbox mode", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page, {});
  try {
    await app.inbox.create({ responses: [{ prompt: "Hello", reply: "Ready" }] });
    await app.chat.sendPrompt("Hello");
    await app.chat.shouldShowAssistantReply("Ready");
    const composer = page.getByRole("textbox", { name: "Message Pi" });
    await composer.fill("/");
    const commands = page.getByRole("listbox", { name: "Commands" });
    for (const name of ["Close Session", "Later", "Archive Session"]) {
      await expect(commands.getByRole("option", { name: new RegExp(name) })).toBeVisible();
    }
    await composer.press("Escape");
    await composer.fill("");
    await composer.press("Meta+o");
    await page.getByRole("button", { name: "/ Actions", exact: true }).click();
    for (const name of ["Close Session", "Later", "Archive Session"]) {
      await expect(page.getByRole("option", { name: new RegExp(`Action: ${name}`) })).toBeVisible();
    }
  } finally {
    await app.dispose();
  }
});

// Run against the complete production stylesheet stack, not just component CSS.
test("shows keyboard selection and compact mockup scope controls", async ({ page }) => {
  const app = await PiChatBrowserDriver.start(page, {});
  try {
    await page.locator("body").press("Meta+o");
    const input = page.getByRole("textbox", { name: "Search folders, worktrees, sessions and actions" });
    await expect(input).toBeFocused();
    const actions = page.getByRole("button", { name: "/ Actions", exact: true });
    await expect(actions).toHaveCSS("font-size", "12px");
    await expect(actions).toHaveCSS("padding", "4px 6px");
    for (const [label, prefix] of [["# Folders", "#"], ["% Worktrees", "%"], ["@ Sessions", "@"], ["/ Actions", "/"], ["All", ""]] as const) {
      await input.press("Tab");
      await expect(input).toBeFocused();
      await expect(input).toHaveValue(prefix);
      await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute("aria-pressed", "true");
    }
    await input.press("Shift+Tab");
    await expect(input).toHaveValue("/");
    await expect(input).toBeFocused();
    await page.getByRole("button", { name: "# Folders", exact: true }).click();
    const projectRow = page.getByRole("option").first();
    await expect(projectRow).toBeVisible();
    await expect(projectRow.getByText("New session", { exact: true })).toHaveCSS("font-size", "12px");
    await expect(projectRow.locator("p").first()).toHaveCSS("font-size", "16px");
    await expect(page.getByText("Open latest session", { exact: true })).toHaveCount(0);
    await actions.click();
    await expect(input).toBeFocused();
    const allRows = page.getByRole("option");
    await expect(allRows).toHaveCount(10);
    for (const name of ["Switch server…", "New worktree"]) {
      await expect(allRows.filter({ has: page.getByText(name, { exact: true }) })).toBeEnabled();
    }
    for (const name of ["Move session to worktree", "Push branch", "Merge worktree", "Remove worktree", "New in main"]) {
      await expect(allRows.filter({ has: page.getByText(name, { exact: true }) })).toBeDisabled();
    }
    await expect(allRows.filter({ has: page.getByText("New session", { exact: true }) })).toHaveCount(1);
    const rows = allRows.and(page.locator(":enabled"));
    await expect(rows).toHaveCount(5);
    await expect(rows.nth(0)).toHaveAttribute("aria-selected", "true");
    await input.press("ArrowDown");
    await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(rows.nth(1)).toHaveCSS("border-top-width", "1px");
    await expect(rows.nth(1)).toHaveCSS("border-top-style", "solid");
    await expect(rows.nth(1)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    const border = await rows.nth(1).evaluate((row) => getComputedStyle(row).borderTopColor);
    expect(border).not.toBe("rgba(0, 0, 0, 0)");
    await input.press("ArrowUp");
    await expect(rows.nth(0)).toHaveAttribute("aria-selected", "true");
    const hovered = await rows.nth(1).boundingBox();
    expect(hovered).not.toBeNull();
    await page.mouse.move(hovered!.x + hovered!.width / 2, hovered!.y + hovered!.height / 2);
    await expect(rows.nth(1)).toHaveAttribute("aria-selected", "true");
    await input.press("ArrowUp");
    await expect(rows.nth(0)).toHaveAttribute("aria-selected", "true");
    await expect(rows.nth(1)).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await input.press("Escape");
    await expect(page.getByRole("listbox", { name: "Folders, worktrees, sessions and actions" })).not.toBeVisible();
  } finally {
    await app.dispose();
  }
});
