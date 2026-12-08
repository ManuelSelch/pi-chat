// @vitest-environment jsdom
import { afterEach, beforeEach, test } from "vitest";
import { WorktreeUiDriver } from "./support/worktree-ui-driver.js";

// Draft: real plugin/Mantine rendering with controlled host replies after approval.
// No Chat App, Playwright, filesystem, or Git implementation belongs in this suite.
let ui: WorktreeUiDriver;
beforeEach(async () => { ui = new WorktreeUiDriver(); await ui.givenSession({ id: "source", status: "idle", branch: "main" }); });
afterEach(async () => { await ui.dispose(); });

test("creation submits only branch and selected base to a fresh-session operation", async () => {
  await ui.open("create");
  await ui.setTarget({ branch: "feat/new-feature", base: "release/test" });

  await ui.submit();

  await ui.shouldRequestCreate({ branch: "feat/new-feature", base: "release/test" });
});

test("Move defaults to the current branch and keeps its form minimal", async () => {
  await ui.givenSession({ id: "source", status: "idle", branch: "feat/a-long-current-feature" });

  await ui.open("move");

  await ui.shouldOfferBase("feat/a-long-current-feature");
  await ui.shouldHaveMinimalForm("move");

  await ui.setTarget({ branch: "feat/implement-plan" });
  await ui.submit();

  await ui.shouldRequestMove({ sessionId: "source", branch: "feat/implement-plan", base: "feat/a-long-current-feature" });
});

test("busy status blocks submission without a request, then idle status enables it", async () => {
  await ui.setSessionStatus("running");
  await ui.open("move");

  await ui.shouldBlockSubmission();
  await ui.shouldHaveNoRequests();

  await ui.setSessionStatus("idle");
  await ui.setTarget({ branch: "feat/after-planning" });
  await ui.submit();

  await ui.shouldRequestMove({ sessionId: "source", branch: "feat/after-planning", base: "main" });
});

test("an occupied-branch error stays inline without losing the target or navigating", async () => {
  await ui.open("move");
  await ui.setTarget({ branch: "main" });
  await ui.failNextRequest("branch-in-use");

  await ui.submit();

  await ui.shouldShowFailure("branch-in-use");
  await ui.shouldRetainTarget({ branch: "main", base: "main" });
  await ui.shouldNotNavigate();
});

test("initialization failure retains inputs and retries entry without requesting another creation", async () => {
  await ui.open("move");
  await ui.setTarget({ branch: "feat/retry-entry" });
  await ui.failNextRequest("session-initialization");

  await ui.submit();

  await ui.shouldShowFailure("session-initialization");
  await ui.shouldRetainTarget({ branch: "feat/retry-entry", base: "main" });
  await ui.shouldNotNavigate();

  await ui.retry();

  await ui.shouldRequestEntryRetryOnly();
});

test("closing creation or Move never sends a lifecycle request", async () => {
  for (const mode of ["create", "move"] as const) {
    await ui.open(mode);
    await ui.shouldHaveMinimalForm(mode);

    await ui.close();

    await ui.shouldBeClosed();
    await ui.shouldHaveNoRequests();
    await ui.shouldNotNavigate();
  }
});
