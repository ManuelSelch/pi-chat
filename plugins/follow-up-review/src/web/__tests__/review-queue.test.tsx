// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ReviewQueue } from "../ReviewQueue.js";
import { ConsentDialog } from "../ConsentDialog.js";
import type { Card, Preview } from "../../contract.js";

const claim = { text: "Review this behavior", sources: [1], inferred: true };
const evidence = [{ kind: "User feedback", quote: "The archived row stayed visible.", source: "file:///local.jsonl#L340" }];
const cards: Card[] = [
  { id: "1", evidence, explanation: { title: "Archived session stays", expected: claim, observed: claim, coverage: claim, prevention: claim } },
  { id: "2", evidence: [{ ...evidence[0]!, quote: "The shortcut did not work." }], explanation: null },
];

window.matchMedia = (media: string) => ({
  matches: false, media, onchange: null,
  addListener: vi.fn(), removeListener: vi.fn(),
  addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
});
afterEach(cleanup);

test("opens a cited excerpt and marks from the card without leaving the queue", () => {
  render(<MantineProvider env="test"><ReviewQueue cards={cards} /></MantineProvider>);
  expect(screen.getByRole("heading", { name: "Archived session stays" })).toBeTruthy();
  expect(screen.queryByText("The archived row stayed visible.")).toBeNull();
  fireEvent.click(screen.getAllByRole("button", { name: "Open source 1: User feedback" })[0]!);
  expect(screen.getByText("The archived row stayed visible.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^Gap$/ }));
  expect(screen.getByText("1 of 2 reviewed")).toBeTruthy();
  expect(screen.getByRole("button", { name: /^Gap$/ }).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: /The shortcut did not work/ }));
  expect(screen.getByText(/explanation couldn’t be generated/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Open evidence" }));
  expect(screen.getAllByText("The shortcut did not work.").length).toBeGreaterThan(1);
});

test("lists both destinations before enabling one explicit approval", () => {
  const preview: Preview = { jobId: "029a28ec-35dd-4791-9af0-383ceb8ddcdd", batch: {
    version: 1, worktree: "sample", model: "example/model", provider: "typesafe", eligible: 1,
    cases: [{ id: "1", jevPacket: [{ role: "user", text: "Missing row" }], evidence }],
  } };
  const approve = vi.fn();
  const cancel = vi.fn();
  render(<MantineProvider env="test"><ConsentDialog preview={preview} busy={false} connected error=""
    onApprove={approve} onCancel={cancel} onExit={() => undefined} /></MantineProvider>);
  expect(screen.getByText("Jev via TypeSafe")).toBeTruthy();
  expect(screen.getByText("example/model via OpenRouter")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Preview outgoing excerpts" }));
  expect(screen.getByText("user: Missing row")).toBeTruthy();
  expect(approve).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(cancel).toHaveBeenCalledOnce();
  expect(approve).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Approve & generate drafts" }));
  expect(approve).toHaveBeenCalledOnce();
});
