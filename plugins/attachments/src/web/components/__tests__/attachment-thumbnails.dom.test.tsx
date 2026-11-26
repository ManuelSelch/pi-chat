// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AttachmentThumbnails } from "../AttachmentThumbnails.js";
import type { DraftImage } from "../../stores/attachment-drafts.js";

afterEach(cleanup);
const item: DraftImage = {
  id: "local", file: { name: "Screenshot-date.png", type: "image/png", size: 1, arrayBuffer: async () => new ArrayBuffer(1) },
  url: "blob:preview", status: "ready", reference: { provider: "attachments", id: "uploaded" },
};

it("shows only the thumbnail and remove control, without redundant names or summaries", () => {
  const remove = vi.fn();
  render(<MantineProvider><AttachmentThumbnails draft={{ items: [item] }} disabled={false} remove={remove} retry={() => {}} /></MantineProvider>);

  expect(screen.getByRole("img", { name: "Screenshot-date.png" })).toBeTruthy();
  expect(screen.queryByText("Screenshot-date.png")).toBeNull();
  expect(screen.queryByText("Ready")).toBeNull();
  expect(screen.queryByText("1 image")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Remove image 1" }));
  expect(remove).toHaveBeenCalledWith("local");
});

it("offers explicit retry on upload failure and reports validation errors", () => {
  const retry = vi.fn();
  render(<MantineProvider><AttachmentThumbnails draft={{ items: [{ ...item, status: "error", error: "Offline" }], error: "Choose a PNG image." }} disabled={false} remove={() => {}} retry={retry} /></MantineProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Retry image 1" }));
  expect(retry).toHaveBeenCalledWith("local");
  expect(screen.getByRole("alert").textContent).toBe("Choose a PNG image.");
});

it("shows upload progress and disables mutations while sending", () => {
  render(<MantineProvider><AttachmentThumbnails draft={{ items: [{ ...item, status: "uploading" }] }} disabled remove={() => {}} retry={() => {}} /></MantineProvider>);

  expect(screen.getByRole("status", { name: "Uploading image" })).toBeTruthy();
  expect((screen.getByRole("button", { name: "Remove image 1" }) as HTMLButtonElement).disabled).toBe(true);
});
