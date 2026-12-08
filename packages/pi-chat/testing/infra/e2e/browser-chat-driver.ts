import { expect, type JSHandle, type Locator, type Page } from "@playwright/test";

export class BrowserChatDriver {
  private scrollTrace?: JSHandle<{ positions: number[]; frame: number }>;

  constructor(
    private readonly page: Page,
    private readonly composer: Locator,
  ) {}

  async editDraft(text: string): Promise<void> {
    await this.composer.fill(text);
  }

  async shouldHaveDraft(text: string): Promise<void> {
    await expect(this.composer).toHaveValue(text);
  }

  async sendPrompt(text: string): Promise<void> {
    await this.composer.fill(text);
    await this.composer.press("Enter");
  }

  async shouldBeSteering(): Promise<void> {
    await expect(this.composer).toHaveAttribute("placeholder", "Steer Pi…");
  }

  async shouldHaveQueuedSteering(messages: readonly string[]): Promise<void> {
    const panel = this.page.getByRole("region", { name: "Queued steering" });
    await expect(panel.getByRole("listitem")).toHaveText([...messages]);
    // The approved panel has no internal scroll area or keyboard helper text.
    await expect(panel).toHaveCSS("overflow-y", "visible");
    await expect(panel).toHaveCSS("max-height", "none");
    await expect(this.page.getByText(/Enter to steer/)).toHaveCount(0);
    await expect(this.composer).toHaveValue("");
  }

  async shouldShowAssistantReply(text: string): Promise<void> {
    await expect(this.page.getByRole("main").getByText(text, { exact: true })).toBeVisible();
  }

  /** Exact rendered user/assistant transcript count; notices and tool activity are not messages. */
  async shouldHaveMessageCount(count: number): Promise<void> {
    // One article per user/assistant transcript message; notices and tool activity are not articles.
    await expect.poll(() => this.page.getByRole("main").locator("article").count()).toBe(count);
  }

  async shouldShowUserMessage(text: string): Promise<void> {
    await expect(this.page.getByRole("main").getByText(text, { exact: true })).toBeVisible();
  }

  async shouldNotShowMessage(text: string): Promise<void> {
    await expect(this.page.getByRole("main").getByText(text, { exact: true })).not.toBeVisible();
  }

  async shouldShowLatestReplyInViewport(text: string): Promise<void> {
    const reply = this.page.getByRole("main").getByText(text, { exact: true });
    await expect(reply).toBeInViewport({ ratio: 1 });
    // Being in the viewport alone is insufficient: the fixed composer can hide it.
    await expect.poll(async () => {
      const replyBox = await reply.boundingBox();
      const composerBox = await this.page.locator("form").filter({ has: this.composer }).boundingBox();
      return replyBox !== null && composerBox !== null && replyBox.y + replyBox.height <= composerBox.y;
    }).toBe(true);
  }

  async shouldKeepReplyOutsideViewport(text: string): Promise<void> {
    const reply = this.page.getByRole("main").getByText(text, { exact: true });
    await expect(reply).toBeVisible();
    await expect(reply).not.toBeInViewport();
  }

  async scrollUpInTranscript(): Promise<void> {
    const previous = await this.page.evaluate(() => window.scrollY);
    expect(previous).toBeGreaterThan(0);
    const main = await this.page.getByRole("main").boundingBox();
    if (!main) throw new Error("Transcript is not visible");
    await this.page.mouse.move(main.x + main.width / 2, 300);
    await this.page.mouse.wheel(0, -600);
    await expect.poll(() => this.page.evaluate(() => window.scrollY)).toBeLessThan(previous - 100);
  }

  /**
   * Start recording frame-by-frame scroll positions, then use a large downward
   * wheel gesture. Keep recording through subsequent response/layout changes.
   */
  async scrollFastToBottom(): Promise<void> {
    const main = await this.page.getByRole("main").boundingBox();
    if (!main) throw new Error("Transcript is not visible");
    await this.page.mouse.move(main.x + main.width / 2, 300);
    this.scrollTrace = await this.page.evaluateHandle(() => {
      const trace = { positions: [window.scrollY], frame: 0 };
      function sample(): void {
        trace.positions.push(window.scrollY);
        trace.frame = requestAnimationFrame(sample);
      }
      trace.frame = requestAnimationFrame(sample);
      return trace;
    });
    await this.page.mouse.wheel(0, 10000);
    await expect.poll(() => this.page.evaluate(() =>
      Math.abs(document.documentElement.scrollHeight - window.innerHeight - window.scrollY),
    )).toBeLessThanOrEqual(1);
  }

  /**
   * Assert the trace never reverses upward by more than 1 CSS pixel, reaches
   * the document bottom within 1 CSS pixel, and stays there for a bounded
   * observation window. Checking only the final position would miss flicker.
   */
  async shouldStayAtBottomWithoutBouncing(): Promise<void> {
    const trace = this.scrollTrace;
    if (!trace) throw new Error("Start a fast scroll before asserting stability");
    try {
      const result = await trace.evaluate(async (recording) => {
        const deadline = performance.now() + 500;
        let maxDistance = 0;
        await new Promise<void>((resolve) => {
          function sample(now: number): void {
            maxDistance = Math.max(maxDistance, Math.abs(document.documentElement.scrollHeight - window.innerHeight - window.scrollY));
            if (now >= deadline) resolve();
            else requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        });
        const positions = [...recording.positions, window.scrollY];
        let peak = positions[0]!;
        let maxUpwardMovement = 0;
        for (const y of positions) {
          peak = Math.max(peak, y);
          maxUpwardMovement = Math.max(maxUpwardMovement, peak - y);
        }
        return { maxUpwardMovement, maxDistance, samples: positions.length };
      });
      expect(result.samples).toBeGreaterThan(2);
      expect(result.maxUpwardMovement, "Transcript reversed upward during a downward scroll or follow update").toBeLessThanOrEqual(1);
      expect(result.maxDistance, "Transcript did not remain at the document bottom").toBeLessThanOrEqual(1);
    } finally {
      await trace.evaluate((recording) => cancelAnimationFrame(recording.frame));
      await trace.dispose();
      this.scrollTrace = undefined;
    }
  }

  async shouldBeIdle(): Promise<void> {
    await expect(this.page.locator("form").filter({ has: this.composer })).not.toHaveAttribute("aria-busy", "true");
  }
}
