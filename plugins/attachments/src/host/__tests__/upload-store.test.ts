import photon from "@silvia-odwyer/photon-node";
import { afterEach, beforeEach, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { UploadStore } from "../upload-store.js";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAEElEQVR4AQEFAPr/AGSWyP8F5gLCJz9MaQAAAABJRU5ErkJggg==";
let directory: string;
let store: UploadStore;
beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), "pi-attachments-")); store = new UploadStore(directory); });
afterEach(async () => { await rm(directory, { recursive: true, force: true }); });

it("stores image bytes outside the project and binds opaque IDs to their session", async () => {
  const upload = await store.upload("session-a", { name: "../../escape.png", mimeType: "image/png", data: png });
  const images = await store.resolve("session-a", [{ provider: "attachments", id: upload.id }]);

  expect(images).toEqual([{ type: "image", mimeType: "image/png", data: png }]);
  await expect(store.resolve("session-b", [{ provider: "attachments", id: upload.id }])).rejects.toThrow();
  await expect(store.resolve("session-a", [{ provider: "other", id: upload.id }])).rejects.toThrow();
  const reopened = new UploadStore(directory);
  expect(await reopened.resolve("session-a", [{ provider: "attachments", id: upload.id }])).toEqual(images);
});

it("rejects spoofed MIME types, malformed base64, oversized images and excess batches", async () => {
  await expect(store.upload("s", { name: "fake.png", mimeType: "image/png", data: btoa("<svg/>") })).rejects.toThrow();
  await expect(store.upload("s", { name: "fake.png", mimeType: "image/jpeg", data: png })).rejects.toThrow();
  await expect(store.upload("s", { name: "bad.png", mimeType: "image/png", data: "!" })).rejects.toThrow();
  await expect(store.upload("s", { name: "large.png", mimeType: "image/png", data: Buffer.alloc(5 * 1024 * 1024 + 1).toString("base64") })).rejects.toThrow();
  await expect(store.resolve("s", Array(5).fill({ provider: "attachments", id: "missing" }))).rejects.toThrow();
});

it.each(["image/jpeg", "image/webp"] as const)("validates and resolves %s image bytes", async mimeType => {
  const image = new photon.PhotonImage(new Uint8Array([100, 150, 200, 255]), 1, 1);
  let data: string;
  try { data = Buffer.from(mimeType === "image/jpeg" ? image.get_bytes_jpeg(80) : image.get_bytes_webp()).toString("base64"); }
  finally { image.free(); }

  const upload = await store.upload("s", { name: "screenshot", mimeType, data });

  expect(await store.resolve("s", [{ provider: "attachments", id: upload.id }])).toEqual([{ type: "image", mimeType, data }]);
});

it("rejects damaged image content even with a valid PNG header", async () => {
  const damaged = Buffer.from(png, "base64").subarray(0, 25).toString("base64");

  await expect(store.upload("s", { name: "broken.png", mimeType: "image/png", data: damaged })).rejects.toThrow("damaged");
});

it("removes abandoned uploads without touching a different session", async () => {
  const upload = await store.upload("a", { name: "shot.png", mimeType: "image/png", data: png });
  await expect(store.remove("b", upload.id)).rejects.toThrow();
  await store.remove("a", upload.id);

  await expect(store.resolve("a", [{ provider: "attachments", id: upload.id }])).rejects.toThrow();
});

it("enforces the combined decoded-byte limit, including duplicate references", async () => {
  const bytes = Buffer.concat([Buffer.from(png, "base64"), Buffer.alloc(5 * 1024 * 1024)]).subarray(0, 5 * 1024 * 1024);
  const upload = await store.upload("a", { name: "large.png", mimeType: "image/png", data: bytes.toString("base64") });
  const reference = { provider: "attachments", id: upload.id };

  await expect(store.resolve("a", [reference, reference])).rejects.toThrow("8 MB");
});

it("enforces the staging quota across concurrent uploads", async () => {
  const uploads = await Promise.allSettled(Array.from({ length: 20 }, () => store.upload("a", { name: "shot.png", mimeType: "image/png", data: png })));

  expect(uploads.filter(result => result.status === "fulfilled")).toHaveLength(16);
  expect(uploads.filter(result => result.status === "rejected")).toHaveLength(4);
});

it("expires uploads after 24 hours", async () => {
  let now = 0;
  const timed = new UploadStore(directory, () => now);
  const upload = await timed.upload("a", { name: "shot.png", mimeType: "image/png", data: png });
  now = 24 * 60 * 60 * 1000 + 1;
  await timed.cleanup();

  await expect(timed.resolve("a", [{ provider: "attachments", id: upload.id }])).rejects.toThrow();
});
