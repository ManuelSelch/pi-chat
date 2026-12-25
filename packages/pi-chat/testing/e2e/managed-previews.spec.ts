import { test } from "../infra/e2e/fixtures.js";
import { ManagedPreviewsDriver } from "../infra/e2e/managed-previews-driver.js";

test.describe("Managed preview lifecycle", () => {
  test.skip(process.platform === "win32", "Managed preview processes use POSIX process groups.");

  let previews: ManagedPreviewsDriver;
  test.beforeEach(async ({ page }) => { previews = await ManagedPreviewsDriver.start(page); });
  test.afterEach(async () => { await previews?.dispose(); });

  test("opens two agent previews and distinguishes tab close, stop, and process exit", async () => {
    await previews.askToStart("Overview");
    await previews.shouldShow("Overview");
    await previews.askToStart("Compact");
    await previews.shouldShow("Compact");

    await previews.closeTab("Compact");
    await previews.shouldShow("Overview");
    await previews.reopen("Compact");
    await previews.shouldShow("Compact");

    await previews.stopFromTab("Compact");
    await previews.shouldBeRemoved("Compact");
    await previews.shouldShow("Overview");

    await previews.letProcessExit("Overview");
    await previews.shouldBeRemoved("Overview", true);
  });
});
