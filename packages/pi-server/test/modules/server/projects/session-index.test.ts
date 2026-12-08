import { afterEach, beforeEach, describe, it } from "vitest";
import { ProjectCatalogueDriver } from "../../../infra/project-catalogue-driver.js";

describe("incremental catalogue session index", () => {
  let catalogue: ProjectCatalogueDriver;
  beforeEach(async () => {
    catalogue = new ProjectCatalogueDriver();
    await catalogue.setup();
  });
  afterEach(async () => { await catalogue.dispose(); });

  it("reuses listings and titles across refreshes and server restarts", async () => {
    await catalogue.saveSession("auto", { name: "Generated", source: "auto" }, { messageText: "first prompt", messageTime: 5000 });
    await catalogue.saveSession("manual", { name: "My title", source: "manual" });
    await catalogue.saveSession("unnamed", { source: "none" });

    await catalogue.refresh();
    await catalogue.shouldReadTranscripts(3);
    await catalogue.shouldShowName("auto", { name: "Generated", source: "auto" });
    await catalogue.shouldShowName("manual", { name: "My title", source: "manual" });
    await catalogue.shouldShowName("unnamed", { source: "none" });
    await catalogue.shouldShowRecord("auto", { firstMessage: "first prompt", messageCount: 1, modified: 5000 });
    await catalogue.shouldShowRecord("unnamed", { firstMessage: "(no messages)", messageCount: 0 });

    await catalogue.refresh();
    await catalogue.shouldReadTranscripts(0);
    await catalogue.restartService();
    await catalogue.refresh();

    await catalogue.shouldReadTranscripts(0);
    await catalogue.shouldShowName("auto", { name: "Generated", source: "auto" });
    await catalogue.shouldShowName("manual", { name: "My title", source: "manual" });
    await catalogue.shouldShowRecord("auto", { firstMessage: "first prompt", messageCount: 1, modified: 5000 });
  });

  it("rereads only changed transcripts and updates listing fields", async () => {
    await catalogue.saveSession("changed", { name: "Generated", source: "auto" });
    await catalogue.saveSession("unchanged", { name: "Keep me", source: "manual" }, { messageText: "keep", messageTime: 5000 });
    await catalogue.refresh();
    await catalogue.shouldReadTranscripts(2);

    await catalogue.appendMessage("changed", "new prompt", 9000);
    await catalogue.refresh();

    await catalogue.shouldReadTranscripts(1);
    await catalogue.shouldShowRecord("changed", { firstMessage: "new prompt", messageCount: 1, modified: 9000 });
    await catalogue.shouldShowName("changed", { name: "Generated", source: "auto" });
    await catalogue.shouldShowName("unchanged", { name: "Keep me", source: "manual" });
    await catalogue.shouldShowRecord("unchanged", { firstMessage: "keep", messageCount: 1, modified: 5000 });

    await catalogue.appendName("changed", { source: "none" });
    await catalogue.refresh();

    await catalogue.shouldReadTranscripts(1);
    await catalogue.shouldShowName("changed", { source: "none" });
  });

  it("detects a replacement transcript even when size and modification time match", async () => {
    await catalogue.saveSession("replaced", { name: "Before", source: "manual" });
    await catalogue.refresh();
    await catalogue.shouldReadTranscripts(1);

    await catalogue.replacePreservingSizeAndMtime("replaced", { name: "After!", source: "manual" });
    await catalogue.refresh();

    await catalogue.shouldReadTranscripts(1);
    await catalogue.shouldShowName("replaced", { name: "After!", source: "manual" });
  });

  it("does not resurrect deleted sessions or reuse their listings after recreation", async () => {
    await catalogue.saveSession("recreated", { name: "Old title", source: "manual" }, { messageText: "old", messageTime: 5000 });
    await catalogue.refresh();
    await catalogue.shouldReadTranscripts(1);

    await catalogue.removeSession("recreated");
    await catalogue.refresh();

    await catalogue.shouldReadTranscripts(0);
    await catalogue.shouldOmitSession("recreated");

    await catalogue.saveSession("recreated", { name: "New title", source: "auto" }, { messageText: "new", messageTime: 9000 });
    await catalogue.refresh();

    await catalogue.shouldReadTranscripts(1);
    await catalogue.shouldShowName("recreated", { name: "New title", source: "auto" });
    await catalogue.shouldShowRecord("recreated", { firstMessage: "new", messageCount: 1, modified: 9000 });
  });

  for (const mode of ["missing", "corrupt", "unwritable"] as const) {
    it(`keeps catalogue listings correct when the index is ${mode}`, async () => {
      await catalogue.saveSession("saved", { name: "Before", source: "manual" });
      await catalogue.refresh();
      await catalogue.shouldReadTranscripts(1);
      await catalogue.damageIndex(mode);
      await catalogue.restartService();

      await catalogue.refresh();

      await catalogue.shouldReadTranscripts(1);
      await catalogue.shouldShowName("saved", { name: "Before", source: "manual" });
    });
  }

  it("retries a failed transcript read instead of caching a partial listing", async () => {
    await catalogue.saveSession("retry", { name: "Available later", source: "manual" });
    await catalogue.failNextRead("retry");

    await catalogue.refresh();

    await catalogue.shouldOmitSession("retry");

    await catalogue.refresh();

    await catalogue.shouldShowName("retry", { name: "Available later", source: "manual" });
  });

  it("does not cache an old listing under a file version written during its read", async () => {
    await catalogue.saveSession("racing", { name: "Before", source: "manual" });
    await catalogue.pauseNextRead("racing");
    const refreshing = catalogue.refresh();
    await catalogue.waitForPausedRead();

    try {
      await catalogue.appendName("racing", { name: "Current", source: "auto" });
    } finally { await catalogue.resumeRead(); }
    await refreshing;
    await catalogue.refresh();

    await catalogue.shouldShowName("racing", { name: "Current", source: "auto" });
    await catalogue.restartService();
    await catalogue.refresh();
    await catalogue.shouldShowName("racing", { name: "Current", source: "auto" });
  });
});
