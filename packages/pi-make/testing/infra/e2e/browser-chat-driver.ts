import { expect, type JSHandle, type Locator, type Page } from "@playwright/test";

export class BrowserChatDriver {
  private scrollTrace?: JSHandle<{ positions: number[]; frame: number }>;
  private steeringScrollOrigin?: { documentY: number; transcriptY: number };

  constructor(
    private readonly page: Page,
    private readonly composer: Locator,
  ) {}

  async editDraft(text: string): Promise<void> {
    await this.composer.fill(text);
  }

  async moveDraftCursorUp(): Promise<void> {
    await this.composer.press("ArrowUp");
  }

  async shouldHaveDraft(text: string): Promise<void> {
    await expect(this.composer).toHaveValue(text);
  }

  async sendPrompt(text: string): Promise<void> {
    await this.composer.fill(text);
    await expect(this.page.getByRole("button", { name: "Send message", exact: true })).toBeEnabled();
    await this.composer.press("Enter");
  }

  async shouldBeSteering(): Promise<void> {
    await expect(this.composer).toHaveAttribute("placeholder", "Steer Pi…");
  }

  async shouldHaveQueuedSteering(messages: readonly string[]): Promise<void> {
    const panel = this.page.getByRole("region", { name: "Queued steering" });
    await expect(panel.getByRole("listitem")).toHaveText([...messages]);
    // The heading stays outside the bounded, independently scrolling message list.
    await expect(panel).toHaveCSS("overflow-y", "visible");
    await expect(panel).toHaveCSS("max-height", "none");
    await expect(this.page.getByText(/Enter to steer/)).toHaveCount(0);
    await expect(this.composer).toHaveValue("");
  }

  private steeringList(): Locator {
    return this.page.getByRole("region", { name: "Queued steering", exact: true }).getByRole("list");
  }

  /** Real browser layout: bounded height, vertical overflow and no horizontal overflow. */
  async shouldHaveBoundedSteering(): Promise<void> {
    const list = this.steeringList();
    await expect(list).toHaveCSS("overflow-y", "auto");
    await expect.poll(() => list.evaluate(element => ({
      bounded: element.getBoundingClientRect().height <= Math.min(160, innerHeight * 0.25) + 1,
      overflowing: element.scrollHeight > element.clientHeight,
      wrapped: element.scrollWidth <= element.clientWidth,
    }))).toEqual({ bounded: true, overflowing: true, wrapped: true });
  }

  /** Wheel-scroll the list; record queue/document/transcript positions before the action. */
  async scrollQueuedSteering(): Promise<void> {
    const list = this.steeringList();
    await expect.poll(() => list.evaluate(element => element.scrollTop)).toBe(0);
    this.steeringScrollOrigin = {
      documentY: await this.page.evaluate(() => window.scrollY),
      transcriptY: (await this.page.getByRole("main").boundingBox())!.y,
    };
    await list.hover();
    await this.page.mouse.wheel(0, 10000);
    await expect.poll(() => list.evaluate(element =>
      Math.abs(element.scrollHeight - element.clientHeight - element.scrollTop),
    )).toBeLessThanOrEqual(1);
    const bottom = await list.evaluate(element => element.scrollTop);
    await this.page.mouse.wheel(0, -600);
    await expect.poll(() => list.evaluate(element => element.scrollTop)).toBeLessThan(bottom);
    await expect.poll(() => this.page.evaluate(() => window.scrollY)).toBe(this.steeringScrollOrigin.documentY);
    await this.page.mouse.wheel(0, 10000);
    await expect.poll(() => list.evaluate(element =>
      Math.abs(element.scrollHeight - element.clientHeight - element.scrollTop),
    )).toBeLessThanOrEqual(1);
    // A second gesture at the boundary also must not chain into the transcript.
    await this.page.mouse.wheel(0, 600);
    await this.page.evaluate(() => new Promise<void>(resolve =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    ));
  }

  /** Assert the queue reached its end while document and transcript positions stayed unchanged. */
  async shouldHaveScrolledSteeringWithoutMovingTranscript(): Promise<void> {
    const origin = this.steeringScrollOrigin;
    if (!origin) throw new Error("Scroll queued steering before asserting independent movement");
    await expect.poll(() => this.steeringList().evaluate(element => element.scrollTop)).toBeGreaterThan(0);
    await expect.poll(() => this.page.evaluate(() => window.scrollY)).toBe(origin.documentY);
    await expect.poll(async () => (await this.page.getByRole("main").boundingBox())!.y).toBe(origin.transcriptY);
    await expect(this.steeringList().getByRole("listitem").last()).toBeInViewport({ ratio: 1 });
  }

  /** Assert heading and composer are in viewport and the composer remains enabled. */
  async shouldShowSteeringHeadingAndComposer(): Promise<void> {
    await expect(this.page.getByText("Queued steering", { exact: true })).toBeInViewport({ ratio: 1 });
    await expect(this.composer).toBeInViewport({ ratio: 1 });
    await expect(this.composer).toBeEnabled();
  }

  /** Assert short list has no overflow or forced cap-height and all items remain visible. */
  async shouldHaveContentSizedSteering(): Promise<void> {
    const list = this.steeringList();
    await expect.poll(() => list.evaluate(element => ({
      fits: element.scrollHeight === element.clientHeight,
      natural: element.getBoundingClientRect().height < Math.min(160, innerHeight * 0.25),
    }))).toEqual({ fits: true, natural: true });
    for (const item of await list.getByRole("listitem").all())
      await expect(item).toBeInViewport({ ratio: 1 });
  }

  async shouldShowAssistantReply(text: string): Promise<void> {
    await expect(this.page.getByRole("main").getByText(text, { exact: true })).toBeVisible();
  }

  async shouldShowMermaidDiagram(): Promise<void> {
    const diagram = this.page.getByRole("main").getByRole("img", { name: "Mermaid diagram", exact: true });
    await expect(diagram).toBeVisible();
    await expect.poll(() => diagram.evaluate(async element => {
      if (!(element instanceof HTMLImageElement)) return false;
      await element.decode();
      return element.naturalWidth > 0 && element.naturalHeight > 0;
    })).toBe(true);
    await expect(this.page.getByRole("main").locator("svg a[href]")).toHaveCount(0);
  }

  async shouldShowFlatMermaidNodes(outline: string): Promise<void> {
    const diagram = this.page.getByRole("main").getByRole("img", { name: "Mermaid diagram", exact: true });
    await expect.poll(() => diagram.evaluate(element => {
      const src = element.getAttribute("src") ?? "";
      const svg = new DOMParser().parseFromString(decodeURIComponent(src.slice(src.indexOf(",") + 1)), "image/svg+xml");
      const css = svg.querySelector("style")?.textContent ?? "";
      const nodeStyle = css.match(/\.node rect[^{}]*\{([^{}]*)\}/)?.[1];
      return {
        outline: nodeStyle?.match(/\bstroke:\s*([^;]+)/)?.[1],
        effects: svg.querySelector("linearGradient, radialGradient, .node[filter], [data-look='neo'].node") !== null,
      };
    })).toEqual({ outline, effects: false });
  }

  async shouldShowMermaidSource(source: string): Promise<void> {
    const transcript = this.page.getByRole("main");
    await expect(transcript.locator("pre code").filter({ hasText: source })).toBeVisible();
  }

  async captureDiagramAssetRequests(url: string): Promise<{ shouldNotLoad: () => void }> {
    const requests: string[] = [];
    await this.page.route(url, route => {
      requests.push(route.request().url());
      return route.abort();
    });
    return { shouldNotLoad: () => expect(requests).toEqual([]) };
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
      const queue = this.page.getByRole("region", { name: "Queued steering", exact: true });
      const obstruction = await queue.count() ? queue : this.page.locator("form").filter({ has: this.composer });
      const obstructionBox = await obstruction.boundingBox();
      return replyBox !== null && obstructionBox !== null && replyBox.y + replyBox.height <= obstructionBox.y;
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
