import { expect, type Page } from "@playwright/test";

/** Starts a session through the same contextual action available to keyboard users. */
export async function createSessionFromQuickSwitcher(page: Page): Promise<void> {
  const drawer = page.getByRole("dialog", { name: "Sessions", exact: true });
  if (await drawer.isVisible()) await drawer.getByRole("button", { name: "Close sessions", exact: true }).click();

  await page.locator("body").press("Meta+o");
  const search = page.getByRole("textbox", { name: /^Search (sessions and projects|folders, worktrees, sessions and actions)$/ });
  await expect(search).toBeFocused();
  await search.fill("/new");
  await page.getByRole("option", { name: /^Action: New session/ }).click();
}
