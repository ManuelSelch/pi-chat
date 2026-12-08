import { afterEach, beforeEach, describe, it } from "vitest";
import { ProjectCatalogueDriver } from "../../../infra/project-catalogue-driver.js";

describe("incremental catalogue title discovery", () => {
  let catalogue: ProjectCatalogueDriver;
  beforeEach(async () => {
    catalogue = new ProjectCatalogueDriver();
    await catalogue.setup();
  });
  afterEach(async () => { await catalogue.dispose(); });

  it("reuses unchanged title provenance across refreshes and server restarts", async () => {
    await catalogue.saveSession("generated", { name: "Generated", source: "auto" });
    await catalogue.saveSession("manual", { name: "My title", source: "manual" });
    await catalogue.saveSession("unnamed", { source: "none" });

    await catalogue.refresh();
    await catalogue.shouldReadNameTranscripts(3);
    await catalogue.refresh();
    await catalogue.shouldReadNameTranscripts(0);
    await catalogue.restartService();
    await catalogue.refresh();

    await catalogue.shouldReadNameTranscripts(0);
    await catalogue.shouldShowName("generated", { name: "Generated", source: "auto" });
    await catalogue.shouldShowName("manual", { name: "My title", source: "manual" });
    await catalogue.shouldShowName("unnamed", { source: "none" });
  });

  it("refreshes only changed titles and preserves manual naming and clearing", async () => {
    await catalogue.saveSession("changed", { name: "Generated", source: "auto" });
    await catalogue.saveSession("unchanged", { name: "Keep me", source: "manual" });
    await catalogue.refresh();
    await catalogue.shouldReadNameTranscripts(2);

    await catalogue.appendName("changed", { name: "My title", source: "manual" });
    await catalogue.refresh();

    await catalogue.shouldReadNameTranscripts(1);
    await catalogue.shouldShowName("changed", { name: "My title", source: "manual" });
    await catalogue.shouldShowName("unchanged", { name: "Keep me", source: "manual" });

    await catalogue.appendName("changed", { source: "none" });
    await catalogue.refresh();

    await catalogue.shouldReadNameTranscripts(1);
    await catalogue.shouldShowName("changed", { source: "none" });
  });

  it("detects a replacement transcript even when size and modification time match", async () => {
    await catalogue.saveSession("replaced", { name: "Before", source: "manual" });
    await catalogue.refresh();
    await catalogue.shouldReadNameTranscripts(1);

    await catalogue.replacePreservingSizeAndMtime("replaced", { name: "After!", source: "manual" });
    await catalogue.refresh();

    await catalogue.shouldReadNameTranscripts(1);
    await catalogue.shouldShowName("replaced", { name: "After!", source: "manual" });
  });

  it("does not resurrect deleted sessions or reuse their names after recreation", async () => {
    await catalogue.saveSession("recreated", { name: "Old title", source: "manual" });
    await catalogue.refresh();
    await catalogue.shouldReadNameTranscripts(1);

    await catalogue.removeSession("recreated");
    await catalogue.refresh();

    await catalogue.shouldReadNameTranscripts(0);
    await catalogue.shouldOmitSession("recreated");

    await catalogue.saveSession("recreated", { name: "New title", source: "auto" });
    await catalogue.refresh();

    await catalogue.shouldReadNameTranscripts(1);
    await catalogue.shouldShowName("recreated", { name: "New title", source: "auto" });
  });

  for (const mode of ["missing", "corrupt", "unwritable"] as const) {
    it(`keeps catalogue titles correct when the title index is ${mode}`, async () => {
      await catalogue.saveSession("saved", { name: "Before", source: "manual" });
      await catalogue.refresh();
      await catalogue.shouldReadNameTranscripts(1);
      await catalogue.damageIndex(mode);
      await catalogue.restartService();
      await catalogue.appendName("saved", { name: "Current", source: "manual" });

      await catalogue.refresh();

      await catalogue.shouldReadNameTranscripts(1);
      await catalogue.shouldShowName("saved", { name: "Current", source: "manual" });
    });
  }

  it("retries a failed transcript read instead of caching an unnamed result", async () => {
    await catalogue.saveSession("retry", { name: "Available later", source: "manual" });
    await catalogue.failNextNameRead("retry");

    await catalogue.refresh();

    await catalogue.shouldShowName("retry", { source: "none" });

    await catalogue.refresh();

    await catalogue.shouldShowName("retry", { name: "Available later", source: "manual" });
  });

  it("does not cache an old title under a file version written during its read", async () => {
    await catalogue.saveSession("racing", { name: "Before", source: "manual" });
    await catalogue.pauseNextNameRead("racing");
    const refreshing = catalogue.refresh();
    await catalogue.waitForPausedRead();

    try {
      await catalogue.appendName("racing", { name: "Current", source: "auto" });
    } finally { await catalogue.resumeNameRead(); }
    await refreshing;
    await catalogue.refresh();

    await catalogue.shouldShowName("racing", { name: "Current", source: "auto" });
    await catalogue.restartService();
    await catalogue.refresh();
    await catalogue.shouldShowName("racing", { name: "Current", source: "auto" });
  });
});
