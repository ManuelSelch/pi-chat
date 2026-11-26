import { beforeEach, expect, it, vi } from "vitest";
import { AttachmentDrafts, type UploadClient } from "../stores/attachment-drafts.js";
import type { ComposerFile } from "@manuelselch/pi-sdk/plugins";

const file: ComposerFile = { name: "Screenshot.png", type: "image/png", size: 100, arrayBuffer: async () => new ArrayBuffer(100) };
let drafts: AttachmentDrafts;
let finish: (value: { id: string; mimeType: "image/png"; size: number }) => void;
let fail: (error: Error) => void;
let upload: ReturnType<typeof vi.fn<UploadClient["upload"]>>;
let remove: ReturnType<typeof vi.fn<UploadClient["remove"]>>;
let revoke: ReturnType<typeof vi.fn<(url: string) => void>>;
beforeEach(() => {
  upload = vi.fn(() => new Promise<{ id: string; mimeType: "image/png"; size: number }>((resolve, reject) => { finish = resolve; fail = reject; }));
  remove = vi.fn(async () => {});
  revoke = vi.fn();
  drafts = new AttachmentDrafts({ upload, remove }, { create: () => "blob:preview", revoke });
});

it("completes an upload in its original draft without touching another session", async () => {
  drafts.add("draft-a", "session-a", [file]);
  expect(drafts.snapshot("draft-a").items[0]?.status).toBe("uploading");
  expect(drafts.snapshot("draft-b").items).toEqual([]);

  finish({ id: "image-a", mimeType: "image/png", size: 100 });
  await Promise.resolve();
  expect(drafts.snapshot("draft-a").items[0]).toMatchObject({ status: "ready", reference: { provider: "attachments", id: "image-a" } });
  expect(drafts.snapshot("draft-b").items).toEqual([]);
  expect(upload).toHaveBeenCalledWith("session-a", file);
});

it("does not resurrect removed images when an in-flight upload completes", async () => {
  drafts.add("a", "s", [file]);
  drafts.remove("a", drafts.snapshot("a").items[0]!.id);
  finish({ id: "late", mimeType: "image/png", size: 100 });
  await Promise.resolve();

  expect(drafts.snapshot("a").items).toEqual([]);
  expect(remove).toHaveBeenCalledWith("s", "late");
  expect(revoke).toHaveBeenCalledWith("blob:preview");
});

it("retains failed images and lets the user retry explicitly", async () => {
  drafts.add("a", "s", [file]);
  fail(new Error("Offline"));
  await Promise.resolve();
  const id = drafts.snapshot("a").items[0]!.id;
  expect(drafts.snapshot("a").items[0]).toMatchObject({ status: "error", error: "Offline" });

  drafts.retry("a", "s", id);
  finish({ id: "retry", mimeType: "image/png", size: 100 });
  await Promise.resolve();
  expect(drafts.snapshot("a").items[0]?.status).toBe("ready");
  expect(upload).toHaveBeenCalledTimes(2);
});

it("clears only delivered references, not images added later", async () => {
  drafts.add("a", "s", [file]);
  finish({ id: "first", mimeType: "image/png", size: 100 });
  await Promise.resolve();
  drafts.add("a", "s", [file]);
  drafts.delivered("a", [{ provider: "attachments", id: "first" }]);

  expect(drafts.snapshot("a").items).toHaveLength(1);
  expect(drafts.snapshot("a").items[0]?.status).toBe("uploading");
});

it("validates format and batch limits without uploading", () => {
  drafts.add("a", "s", [{ ...file, type: "text/plain" }]);
  expect(drafts.snapshot("a").error).toContain("PNG");
  drafts.add("a", "s", Array(5).fill(file));
  expect(drafts.snapshot("a").error).toContain("four");
  drafts.add("a", "s", [{ ...file, size: 6 * 1024 * 1024 }]);
  expect(drafts.snapshot("a").error).toContain("5 MB");
  expect(upload).not.toHaveBeenCalled();
});

it("releases object URLs and cleans late uploads on disposal", async () => {
  drafts.add("a", "s", [file]);
  drafts.dispose();
  finish({ id: "late", mimeType: "image/png", size: 100 });
  await Promise.resolve();

  expect(revoke).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledWith("s", "late");
});
