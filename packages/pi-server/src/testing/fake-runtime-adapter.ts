import type { ExtensionUIContext } from "@earendil-works/pi-coding-agent";
import { resolveHeadlessTheme } from "../runtime/pi/infra/headless-theme.js";
import { parseBashInput } from "../runtime/pi/bash-input.js";
import type { ImageContent, ChatMessage, CommandCompletionItem, ThinkingLevel, UiPromptResult } from "@manuelselch/pi-sdk/protocol";
import type { RuntimeAdapter, RuntimeEvent, RuntimeSnapshot } from "../runtime/contracts.js";
import { UiPromptRegistry } from "../extensions/ui/ui-prompt-registry.js";
import { createWebUiContext } from "../runtime/pi/web-ui-context.js";

export class FakeRuntimeAdapter implements RuntimeAdapter {
  private readonly listeners = new Set<(event: RuntimeEvent) => void>();
  private messages: ChatMessage[] = [];
  private readonly messageImages = new Map<string, ImageContent[]>();
  private streaming = false;
  private run = 0;
  private ui?: ExtensionUIContext;
  private readonly resolvedTheme = resolveHeadlessTheme("dark", []);
  sessionTheme() { return this.resolvedTheme.palette; }
  /**
   * A real dialog stack, so a question an extension asks reaches a browser and
   * is answered by it. Auto-cancelling here instead would make every test of a
   * modal-driven flow pass without the modal ever existing.
   */
  private readonly promptRegistry = new UiPromptRegistry((prompts) => this.emit({ type: "prompts", prompts }));

  private projectPath = process.cwd();

  /** Named when a test needs two tabs: the registry keys them by session id. */
  constructor(private id: string = "fake-session") {}

  snapshot(): RuntimeSnapshot {
    return {
      sessionId: this.id,
      sessionPath: `${this.id}.jsonl`,
      projectPath: this.projectPath,
      messages: [...this.messages],
      isStreaming: this.streaming,
      actions: {
        features: [
          { id: "thinking.level", group: "model", kind: "select", title: "Thinking level", state: { value: "off", options: ["off"] } },
        ],
        commands: [{ name: "fake", description: "A command for tests" }],
      },
      prompts: this.promptRegistry.list(),
      widgets: [],
      footer: [],
    };
  }

  readMessageImage(messageId: string, index: number): ImageContent {
    const image = this.messageImages.get(messageId)?.[index];
    if (!image) throw new Error("Image is unavailable.");
    return image;
  }

  async prompt(message: string, images: ImageContent[] = []): Promise<void> {
    if (this.streaming) throw new Error("The runtime is already streaming");
    const runId = `fake-${++this.run}`;
    const bash = parseBashInput(message);
    if (bash) {
      if (!bash.command.trim()) throw new Error("Bash command is empty.");
      this.messages.push({ id: runId, role: "bash", bash: { ...bash, output: "Fake bash output\n", status: "success", exitCode: 0, truncated: false } });
      return;
    }
    const user: ChatMessage = { id: `${runId}-user`, role: "user", text: message, ...(images.length ? { images: images.map((image, index) => ({ index, mimeType: image.mimeType })) } : {}) };
    this.messageImages.set(user.id, images);
    this.messages.push(user);
    this.emit({ type: "messageFinal", runId, message: user });
    this.streaming = true;
    this.emit({ type: "runtimeStatus", status: "running" });
    this.emit({ type: "assistantDelta", runId, delta: "Hello " });
    this.emit({ type: "assistantDelta", runId, delta: "from Pi Chat." });
    const final = { id: `${runId}-assistant`, role: "assistant" as const, text: "Hello from Pi Chat." };
    this.messages.push(final);
    this.emit({ type: "messageFinal", runId, message: final });
    this.streaming = false;
    this.emit({ type: "runtimeStatus", status: "idle" });
  }

  async setModel(): Promise<void> {}

  async compact(): Promise<void> {}
  async reload(): Promise<void> {}

  /** Test double: rekeys the runtime and keeps its projected transcript. */
  async moveToProject(projectPath: string): Promise<void> {
    const previousSessionId = this.id;
    this.projectPath = projectPath;
    this.id = `${previousSessionId}-moved`;
    this.emit({ type: "sessionSwitch", previousSessionId, sessionId: this.id });
  }
  async completeCommandArguments(_commandName: string, _argumentPrefix: string): Promise<CommandCompletionItem[]> { return []; }

  /**
   * Built once: a caller may compare the surface it was handed against the
   * session's own.
   */
  uiContext(): ExtensionUIContext {
    this.ui ??= createWebUiContext({
      onNotify: (message, level) => this.emit({ type: "notification", level, message }),
      onPrompt: (request) => this.promptRegistry.ask(request),
    }, this.resolvedTheme.theme);
    return this.ui;
  }

  respondToPrompt(promptId: string, result: UiPromptResult): void {
    this.promptRegistry.respond(promptId, result);
  }

  async abort(): Promise<void> {
    this.streaming = false;
    this.emit({ type: "runtimeStatus", status: "idle" });
  }

  setThinkingLevel(_level: ThinkingLevel): void {}

  subscribe(listener: (event: RuntimeEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispose(): void {
    this.promptRegistry.cancelAll();
    this.listeners.clear();
  }

  private emit(event: RuntimeEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}
