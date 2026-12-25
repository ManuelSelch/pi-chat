// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { PluginSidePanelProps, PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Card, JobState, Preview } from "../../contract.js";
import { ReviewContainer } from "../ReviewContainer.js";

type Result<T> = { ok: true; value: T } | { ok: false; message: string };
const jobId = "029a28ec-35dd-4791-9af0-383ceb8ddcdd";
const job = { sessionId: "session", jobId };
const evidence = [{ kind: "User feedback", quote: "The archived row stayed visible.", source: "file:///local.jsonl#L340" }];
const cards: Card[] = [{ id: "1", evidence, explanation: null }];
const preview: Preview = { jobId, batch: {
  version: 1, worktree: "sample", model: "example/model", provider: "typesafe", eligible: 1,
  cases: [{ id: "1", jevPacket: [{ role: "user", text: "Missing row" }], evidence }],
} };

const toolbar: PluginSidePanelProps<ReactNode> = {
  RefreshAction: ({ label, disabled, onRefresh }) => <button aria-label={`Toolbar: ${label}`} disabled={disabled} onClick={onRefresh} />,
  renderToolbar: actions => actions,
};

class ReviewDriver {
  private prepare = vi.fn<(input: { sessionId: string }) => Promise<Result<Preview>>>().mockResolvedValue({ ok: true, value: preview });
  private approve = vi.fn<(input: typeof job) => Promise<Result<JobState>>>().mockResolvedValue({ ok: true, value: { status: "running" } });
  private cancel = vi.fn<(input: typeof job) => Promise<Result<null>>>().mockResolvedValue({ ok: true, value: null });
  private status = vi.fn<(input: typeof job) => Promise<Result<JobState>>>().mockResolvedValue({ ok: true, value: { status: "ready", cards } });
  private client = { plugin: () => ({ prepare: this.prepare, approve: this.approve, cancel: this.cancel, status: this.status }) } as unknown as PiClient;
  private view?: ReturnType<typeof render>;

  open() {
    const host: PluginUIHost = {
      connected: true, activeSessionId: job.sessionId, sessions: [], request: invoke => invoke(this.client),
      createSession: async () => { throw new Error("Unexpected navigation"); },
      focusSession: vi.fn(), focusComposer: vi.fn(), openQuickSwitcher: vi.fn(),
      useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd: vi.fn() }),
    };
    const view = <MantineProvider env="test"><ReviewContainer host={host} sessionId={job.sessionId} toolbar={toolbar} /></MantineProvider>;
    this.view = render(view);
  }

  close() { this.view?.unmount(); }
  async scan() { await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Toolbar: Scan worktree" })); }); }
  async approveBatch() { await act(async () => { fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Approve & generate drafts" })); }); }
  async cancelBatch() { await act(async () => { fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" })); }); }
  deferScan() {
    let complete!: (result: Result<Preview>) => void;
    this.prepare.mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
    return async () => { await act(async () => { complete({ ok: true, value: preview }); }); };
  }
  refuseApproval() { this.approve.mockResolvedValueOnce({ ok: false, message: "Approval rejected" }); }
  loseApprovalReply() { this.approve.mockRejectedValueOnce(new Error("Disconnected")); }
  failFirstStatusRead() { this.status.mockRejectedValueOnce(new Error("Disconnected")); }
  reportFailedJob() { this.status.mockResolvedValueOnce({ ok: true, value: { status: "failed", message: "Draft generation failed" } }); }
  async retryStatus() { await act(async () => { await vi.advanceTimersByTimeAsync(1800); }); }
  shouldOfferConsent() { expect(screen.getByRole("dialog", { name: "Approve the review batch" })).toBeTruthy(); }
  shouldNotOfferConsent() { expect(screen.queryByRole("dialog")).toBeNull(); }
  shouldShowError(message: string) { expect(screen.getByRole("alert").textContent).toContain(message); }
  shouldCancelPreparedBatch() { expect(this.cancel).toHaveBeenCalledExactlyOnceWith(job); }
  shouldNotSendBatch() { expect(this.approve).not.toHaveBeenCalled(); expect(this.status).not.toHaveBeenCalled(); }
  shouldNotPoll() { expect(this.status).not.toHaveBeenCalled(); }
  shouldNotResendApproval() { expect(this.approve).toHaveBeenCalledExactlyOnceWith(job); }
  shouldPollOriginalBatch(times: number) { expect(this.status.mock.calls).toEqual(Array.from({ length: times }, () => [job])); }
  shouldShowDraft() { expect(screen.getByRole("heading", { name: evidence[0]!.quote })).toBeTruthy(); }
  shouldAllowScan() { expect((screen.getByRole("button", { name: "Toolbar: Scan worktree" }) as HTMLButtonElement).disabled).toBe(false); }
}

vi.stubGlobal("matchMedia", (media: string) => ({
  matches: false, media, addListener: vi.fn(), removeListener: vi.fn(),
  addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
}));
afterEach(() => { cleanup(); vi.useRealTimers(); });
let app: ReviewDriver;
beforeEach(() => { app = new ReviewDriver(); app.open(); });

test("cancelling consent discards the prepared batch without sending it", async () => {
  await app.scan();
  app.shouldOfferConsent();

  await app.cancelBatch();

  app.shouldCancelPreparedBatch();
  app.shouldNotSendBatch();
  app.shouldNotOfferConsent();
  app.shouldAllowScan();
});

test("a scan that completes after closing the panel releases the prepared batch", async () => {
  const completeScan = app.deferScan();
  await app.scan();
  app.close();

  await completeScan();

  app.shouldCancelPreparedBatch();
  app.shouldNotSendBatch();
});

test("an explicit approval rejection preserves consent and does not poll", async () => {
  app.refuseApproval();
  await app.scan();

  await app.approveBatch();

  app.shouldOfferConsent();
  app.shouldShowError("Approval rejected");
  app.shouldNotPoll();
});

test("a lost approval reply retries status for the same batch without resending approval", async () => {
  vi.useFakeTimers();
  app.loseApprovalReply();
  app.failFirstStatusRead();
  await app.scan();

  await app.approveBatch();
  app.shouldNotOfferConsent();
  app.shouldShowError("The review batch status is unavailable");
  await app.retryStatus();

  app.shouldNotResendApproval();
  app.shouldPollOriginalBatch(2);
  app.shouldShowDraft();
});

test("a failed generation frees the user to start a new scan", async () => {
  app.reportFailedJob();
  await app.scan();

  await app.approveBatch();

  app.shouldShowError("Draft generation failed");
  app.shouldAllowScan();
});
