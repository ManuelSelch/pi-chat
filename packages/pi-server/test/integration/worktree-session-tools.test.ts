import { afterEach, beforeEach, it } from "vitest";
import { WorktreeSessionDriver } from "../infra/worktree-session-driver.js";

let driver: WorktreeSessionDriver;
beforeEach(async () => {
  driver = new WorktreeSessionDriver();
  await driver.open();
});
afterEach(async () => { await driver.dispose(); });

it("continues the planning conversation in an existing worktree", async () => {
  await driver.discussFeature();
  await driver.requestSessionMove();

  await driver.shouldContinuePlanningInWorktree();
});

it("starts the requested review workflow in a separate worktree session", async () => {
  await driver.discussFeature();
  await driver.requestPrReview();

  await driver.shouldRunSeparatePrReview();
});

it("rejects a folder that is not a linked worktree before asking for approval", async () => {
  await driver.requestInvalidSessionMove();

  driver.shouldRejectNonWorktreeDestination();
});
