import { expect, type Page } from "@playwright/test";

/** Starts a session through the same contextual action available to keyboard users. */
export async function createSessionFromQuickSwitcher(page: Page): Promise<void> {
  const sessions = page.getByRole("button", { name: "Sessions", exact: true });
  if ((page.viewportSize()?.width ?? Infinity) < 640 && await sessions.getAttribute("aria-expanded") === "true") {
    const drawer = page.getByRole("dialog", { name: "Sessions", exact: true });
    await drawer.getByRole("button", { name: "Close sessions", exact: true }).click();
    await expect(drawer).toBeHidden();
  }

  await page.locator("body").press("Meta+o");
  const switcher = page.getByRole("dialog", { name: "Quick switcher" });
  const search = switcher.getByRole("textbox", { name: "Search folders, worktrees, sessions and actions" });
  await expect(search).toBeFocused();
  await search.fill("/new");
  await switcher.getByRole("option", { name: /^Action: New session/ }).click();
}
