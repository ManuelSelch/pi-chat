// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { tokenUsageContract } from "../contract.js";
import { activityContract } from "../activity/contract.js";
import { createPlugin } from "../catalog/host.js";
import { tokenUsagePlugin, tokenUsageUI } from "../web/index.js";

describe("token-usage plugin", () => {
  it("provides the contract under its own id", () => {
    expect(tokenUsagePlugin.id).toBe("token-usage");
    expect(tokenUsageContract.id).toBe("token-usage");
    expect(tokenUsagePlugin.provides).toContain(tokenUsageContract);
    expect(tokenUsagePlugin.provides).toContain(activityContract);
    expect(createPlugin().rpcContracts).toContain(activityContract);
  });

  it("preserves the Usage side-panel tab with its label and icon", () => {
    const contribution = tokenUsageUI.contributions?.[0];

    expect(contribution?.id).toBe("token-usage.usage");
    expect(contribution?.placement).toBe("side-panel");
    if (contribution?.placement !== "side-panel") throw new Error("expected a side-panel contribution");
    expect(contribution.label).toBe("Usage");
    expect(typeof contribution.Icon).toBe("function");
  });

  it("adds Activity alongside Usage", () => {
    const contribution = tokenUsageUI.contributions?.find(entry => entry.id === "token-usage.activity");

    expect(contribution?.placement).toBe("side-panel");
    if (contribution?.placement !== "side-panel") throw new Error("expected Activity side-panel contribution");
    expect(contribution.label).toBe("Activity");
    expect(typeof contribution.Icon).toBe("function");
    expect(typeof contribution.Component).toBe("function");
  });
});
