// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { tokenUsageContract } from "../contract.js";
import { tokenUsagePlugin, tokenUsageUI } from "../web/index.js";

describe("token-usage plugin", () => {
  it("provides the contract under its own id", () => {
    expect(tokenUsagePlugin.id).toBe("token-usage");
    expect(tokenUsageContract.id).toBe("token-usage");
    expect(tokenUsagePlugin.provides).toContain(tokenUsageContract);
  });

  it("contributes one side-panel tab with a label and icon", () => {
    const contribution = tokenUsageUI.contributions?.[0];

    expect(contribution?.id).toBe("token-usage.usage");
    expect(contribution?.placement).toBe("side-panel");
    if (contribution?.placement !== "side-panel") throw new Error("expected a side-panel contribution");
    expect(contribution.label).toBe("Usage");
    expect(typeof contribution.Icon).toBe("function");
  });
});
