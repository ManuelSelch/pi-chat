import { describe, expect, it } from "vitest";
import { createKaneoPlugin, kaneoContract, type KaneoResult, type KaneoTaskDetail } from "../index.js";

describe("public host contract", () => {
  it("exports the agreed RPC methods and validates success/error envelopes", () => {
    expect(Object.keys(kaneoContract.methods)).toEqual(["context", "workspaces", "projects", "save-mapping", "tasks", "detail", "worktree-link", "save-worktree-link", "change-status"]);
    const detail: KaneoResult<KaneoTaskDetail> = { ok: true, value: { id: "t", ticketId: "PIC-1", title: "Task", status: "In review", statusId: "in-review", assignee: null, parentId: null, description: "Body", comments: [{ id: "c", author: "User", content: "Hi" }] } };
    expect(kaneoContract.methods.detail.output.parse(detail)).toEqual(detail);
    expect(kaneoContract.methods.detail.output.parse({ ok: false, error: { code: "http-401", message: "Retry" } })).toEqual({ ok: false, error: { code: "http-401", message: "Retry" } });
    expect(() => kaneoContract.methods.detail.output.parse({ ok: true, value: { ...detail.value, status: "done" } })).toThrow();
  });
  it("constructs and starts the optional plugin without configured credentials", async () => {
    const plugin = createKaneoPlugin({ getSession: async () => ({ projectPath: "/missing" }) }, { apiUrl: "", apiKey: "" });
    expect(plugin.id).toBe("kaneo");
    expect(await plugin.host?.()).toHaveProperty("setup");
  });
});
