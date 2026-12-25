/** @vitest-environment jsdom */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MantineProvider } from "@mantine/core";
import { MessageList } from "../components/MessageList.js";
import type { ChatViewMessage } from "../../../../app/stores/chat-state.js";

const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), render: vi.fn() }));
vi.mock("mermaid", () => ({ default: mermaid }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function renderMessages(messages: ChatViewMessage[], draft?: { runId: string; text: string; thinking: string }, compact = false) {
  return render(
    <MantineProvider>
      <MessageList messages={messages} draft={draft} compact={compact} />
    </MantineProvider>,
  );
}

function tool(id: string, name: string, status: "running" | "success" | "error" = "success"): ChatViewMessage {
  return { id, role: "tool", tool: { toolCallId: id, name, status, argsText: `args-${id}`, outputText: `result-${id}` } };
}

describe("MessageList", () => {
  it("leaves a new transcript blank without a welcome message", () => {
    const { container } = renderMessages([]);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.queryByText("A minimal local chat powered by your Pi session.")).toBeNull();
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe("");
  });

  it("keeps a streaming Mermaid fence as code and renders it after finalization", async () => {
    const source = "flowchart LR\nA-->B";
    const text = `A diagram:\n\n\`\`\`mermaid\n${source}\n\`\`\`\n\nEnd of reply.`;
    mermaid.render.mockResolvedValue({ svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"/>' });
    const { container, rerender } = renderMessages([], { runId: "live", text, thinking: "" });

    await screen.findByText("End of reply.");
    expect(container.querySelector("pre code")?.textContent?.trim()).toBe(source);
    expect(mermaid.render).not.toHaveBeenCalled();
    expect(screen.queryByRole("img", { name: "Mermaid diagram" })).toBeNull();

    rerender(<MantineProvider><MessageList messages={[{ id: "answer", role: "assistant", text }]} draft={undefined} /></MantineProvider>);

    const diagram = await screen.findByRole("img", { name: "Mermaid diagram" });
    expect(diagram.getAttribute("src")).toMatch(/^data:image\/svg\+xml,/);
    expect(mermaid.render).toHaveBeenCalledTimes(1);
    expect(screen.getByText("End of reply.")).not.toBeNull();
  });

  it("keeps the original source visible when a settled diagram fails", async () => {
    const source = "flowchart LR\nA[Broken";
    mermaid.render.mockRejectedValue(new Error("parser details"));
    const { container } = renderMessages([{ id: "user", role: "user", text: `\`\`\`mermaid\n${source}\n\`\`\`` }]);

    expect((await screen.findByRole("alert")).textContent).toBe("Could not render Mermaid diagram.");
    expect(container.querySelector("pre code")?.textContent).toBe(source);
    expect(screen.queryByText("parser details")).toBeNull();
  });

  it.each([true, false])("preserves user newlines without changing assistant Markdown (compact=%s)", async (compact) => {
    const { container } = renderMessages([
      { id: "user", role: "user", text: "A\nB\nC\n\n**Bold**\nNext line\n\n```text\nx\ny\n```" },
      { id: "assistant", role: "assistant", text: "Assistant\ncontinuation" },
    ], undefined, compact);

    await screen.findByText("Bold");
    const articles = container.querySelectorAll("article");
    expect(articles[0]?.querySelector("p")?.innerHTML).toBe("A<br>\nB<br>\nC");
    expect(articles[0]?.querySelector("strong")?.textContent).toBe("Bold");
    expect(articles[0]?.querySelector("pre code")?.textContent).toBe("x\ny\n");
    expect(articles[1]?.querySelector(".markdown p")?.innerHTML).toBe("Assistant\ncontinuation");
  });

  it.each([true, false])("shows Pi labels only outside compact mode (compact=%s)", async (compact) => {
    renderMessages([
      { id: "thinking", role: "assistant", text: "", thinking: "Inspect first" },
      { id: "answer", role: "assistant", text: "Final answer" },
    ], { runId: "live", text: "Streaming answer", thinking: "Still thinking" }, compact);
    expect(screen.queryAllByText("Pi")).toHaveLength(compact ? 0 : 3);
    expect(await screen.findByText("Final answer")).not.toBeNull();
    expect(await screen.findByText("Streaming answer")).not.toBeNull();
  });

  it("groups consecutive compact tools by name and keeps reasoning and answer in order", async () => {
    const { container } = renderMessages([
      { id: "a", role: "assistant", text: "", thinking: "Inspect first" },
      tool("r1", "read"), tool("w1", "write"), tool("r2", "read"),
      { id: "b", role: "assistant", text: "", thinking: "Now verify" },
      tool("b1", "bash"),
      { id: "c", role: "assistant", text: "Final answer" },
    ], undefined, true);
    const groups = screen.getAllByTestId("tool-group") as HTMLDetailsElement[];
    expect(groups.map((group) => group.querySelector("summary")?.textContent)).toEqual(["Used 4 read, write, bash"]);
    expect(groups.every((group) => !group.open)).toBe(true);
    const first = groups[0]!;
    expect(first.querySelectorAll("[data-testid='tool-card']")).toHaveLength(4);
    expect(first.querySelectorAll("[data-testid='thinking-panel']")).toHaveLength(2);
    expect(Array.from(first.querySelectorAll("[data-testid]")).map((row) => row.getAttribute("data-testid"))).toEqual([
      "thinking-panel", "tool-card", "tool-card", "tool-card", "thinking-panel", "tool-card",
    ]);
    expect(Array.from(container.querySelector("section")!.children).map((row) => row.tagName)).toEqual(["DETAILS", "ARTICLE"]);
    first.open = true;
    fireEvent(first, new Event("toggle"));
    const card = first.querySelector("[data-testid='tool-card']") as HTMLDetailsElement;
    card.open = true;
    fireEvent(card, new Event("toggle"));
    expect(card.textContent).toContain("args-r1");
    expect(card.textContent).toContain("result-r1");
    expect(await screen.findByText("Final answer")).not.toBeNull();
  });

  it("summarizes MCP tools by server in first-use order without changing expanded names", () => {
    const names = [
      "codemode", "mcp__sonar_personal__search_issues", "read",
      "mcp__sonar_personal__quality_gate", "mcp__gitlab__list_mrs",
      "mcp__gitlab__list_mrs", "bash",
    ];
    renderMessages(names.map((name, index) => tool(`m${index}`, name)), undefined, true);

    const group = screen.getByTestId("tool-group") as HTMLDetailsElement;
    expect(group.querySelector("summary")?.textContent).toBe("Used 7 codemode, Sonar Personal, read, Gitlab, bash");
    expect(group.open).toBe(false);
    const cards = group.querySelectorAll("[data-testid='tool-card']");
    expect(cards).toHaveLength(names.length);
    names.forEach((name, index) => expect(cards[index]?.querySelector("summary")?.textContent).toContain(name));
  });

  it.each(["mcp__", "mcp____search", "mcp__server__", "mcp__server", "custom__server__tool"])("leaves non-MCP or incomplete tool names unchanged: %s", (name) => {
    renderMessages([tool("tool", name)], undefined, true);

    expect(screen.getByTestId("tool-group").querySelector("summary")?.textContent).toBe(`Used 1 ${name}`);
  });

  it("moves the final answer's thinking into the group without hiding its text", async () => {
    renderMessages([tool("r", "read"), { id: "answer", role: "assistant", text: "Final answer", thinking: "Conclusion" }], undefined, true);
    const group = screen.getByTestId("tool-group");
    expect(group.querySelectorAll("[data-testid='thinking-panel']")).toHaveLength(1);
    expect(group.textContent).not.toContain("Final answer");
    expect(await screen.findByText("Final answer")).not.toBeNull();
  });

  it("shows standalone streaming thinking in one collapsed panel through updates", () => {
    const { rerender, container } = renderMessages([], { runId: "run", text: "", thinking: "Start" }, true);
    const panel = screen.getByTestId("thinking-panel") as HTMLDetailsElement;
    expect(screen.queryByTestId("tool-group")).toBeNull();
    expect(panel.open).toBe(false);
    expect(container.querySelector(".stream-cursor")).toBeNull();
    rerender(<MantineProvider><MessageList messages={[]} draft={{ runId: "run", text: "", thinking: "Start more" }} compact /></MantineProvider>);
    expect(screen.getByTestId("thinking-panel")).toBe(panel);
    panel.open = true;
    fireEvent(panel, new Event("toggle"));
    rerender(<MantineProvider><MessageList messages={[]} draft={{ runId: "run", text: "Answer", thinking: "Start more" }} compact /></MantineProvider>);
    expect(screen.getByTestId("thinking-panel")).toBe(panel);
    expect(panel.open).toBe(true);
    expect(panel.textContent).not.toContain("Answer");
  });

  it("appends live thinking to the preceding tools without opening the group", () => {
    renderMessages([tool("r", "read")], { runId: "run", text: "", thinking: "Checking" }, true);
    const group = screen.getByTestId("tool-group") as HTMLDetailsElement;
    expect(group.open).toBe(false);
    expect(group.querySelectorAll("[data-testid='thinking-panel']")).toHaveLength(1);
    expect(group.querySelector("summary")?.textContent).toBe("Used 1 read");
  });

  it("keeps mixed thinking and tools complete at the history boundary", () => {
    renderMessages([
      { id: "u", role: "user", text: "Start" },
      ...Array.from({ length: 24 }, (_, i): ChatViewMessage[] => [
        { id: `a${i}`, role: "assistant", text: "", thinking: `Thought ${i}` }, tool(`r${i}`, "read"),
      ]).flat(),
      { id: "answer", role: "assistant", text: "Answer", thinking: "Conclusion" },
    ], undefined, true);
    expect(screen.getByText("Used 24 read")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Show earlier messages/ })).toBeNull();
    expect(screen.getAllByTestId("thinking-panel")).toHaveLength(25);
  });

  it("leaves comfortable tools ungrouped", () => {
    renderMessages([tool("r1", "read"), tool("r2", "read")]);
    expect(screen.queryByTestId("tool-group")).toBeNull();
    expect(screen.getAllByTestId("tool-card")).toHaveLength(2);
  });

  it.each<ChatViewMessage>([
    { id: "boundary", role: "notice", level: "info", text: "Notice" },
    { id: "boundary", role: "user", text: "Next request" },
    { id: "boundary", role: "custom", customType: "extension", text: "Extension output" },
    { id: "boundary", role: "assistant", text: "Progress update", thinking: "Reasoning" },
  ])("does not group across visible $role messages", (boundary) => {
    renderMessages([tool("r1", "read"), boundary, tool("r2", "read")], undefined, true);
    expect(screen.getAllByTestId("tool-group")).toHaveLength(2);
  });

  it("preserves an expanded tool group when live thinking becomes a final answer", async () => {
    const messages = [tool("r", "read")];
    const { rerender } = renderMessages(messages, { runId: "run", text: "", thinking: "Checking" }, true);
    const group = screen.getByTestId("tool-group") as HTMLDetailsElement;
    group.open = true;
    fireEvent(group, new Event("toggle"));
    rerender(<MantineProvider><MessageList messages={[...messages, { id: "answer", role: "assistant", text: "Done", thinking: "Checked" }]} draft={undefined} compact /></MantineProvider>);
    expect(screen.getByTestId("tool-group")).toBe(group);
    expect(group.open).toBe(true);
    expect(group.querySelectorAll("[data-testid='thinking-panel']")).toHaveLength(1);
    expect(await screen.findByText("Done")).not.toBeNull();
  });

  it("keeps a complete tool group at the visible history boundary", () => {
    renderMessages([
      { id: "u", role: "user", text: "Start" },
      ...Array.from({ length: 45 }, (_, i) => tool(`r${i}`, "read")),
    ], undefined, true);
    expect(screen.getByText("Used 45 read")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /Show earlier messages/ })).toBeNull();
  });

  it("shows 40 grouped rows and reveals 100 more per click", () => {
    const { container } = renderMessages(Array.from({ length: 75 }, (_, i): ChatViewMessage[] => [
      { id: `a${i}`, role: "assistant", text: "", thinking: `Thought ${i}` },
      tool(`r${i}`, "read"),
      { id: `answer${i}`, role: "assistant", text: `Answer ${i}`, thinking: "Conclusion" },
    ]).flat(), undefined, true);
    const section = container.querySelector("section")!;
    expect(section.children).toHaveLength(41); // 40 rows plus the button
    expect(screen.getAllByTestId("tool-group")).toHaveLength(20);
    expect(screen.getAllByTestId("thinking-panel")).toHaveLength(40);
    fireEvent.click(screen.getByRole("button", { name: "Show earlier messages (110)" }));
    expect(section.children).toHaveLength(141);
    expect(screen.getAllByTestId("tool-group")).toHaveLength(70);
    fireEvent.click(screen.getByRole("button", { name: "Show earlier messages (10)" }));
    expect(section.children).toHaveLength(150);
    expect(screen.queryByRole("button", { name: /Show earlier messages/ })).toBeNull();
  });

  it("does not reduce visible history when streaming thinking extends a group", () => {
    const messages: ChatViewMessage[] = [
      ...Array.from({ length: 39 }, (_, i): ChatViewMessage => ({ id: `u${i}`, role: "user", text: `Request ${i}` })),
      tool("r", "read"),
    ];
    const { rerender, container } = renderMessages(messages, undefined, true);
    const group = screen.getByTestId("tool-group");
    rerender(<MantineProvider><MessageList messages={messages} draft={{ runId: "run", text: "", thinking: "Checking" }} compact /></MantineProvider>);
    expect(container.querySelector("section")!.children).toHaveLength(40);
    expect(screen.getByTestId("tool-group")).toBe(group);
    expect(screen.queryByRole("button", { name: /Show earlier messages/ })).toBeNull();
  });

  it("keeps comfortable pagination based on individual messages", () => {
    renderMessages(Array.from({ length: 41 }, (_, i) => tool(`r${i}`, "read")));
    expect(screen.getAllByTestId("tool-card")).toHaveLength(40);
    fireEvent.click(screen.getByRole("button", { name: "Show earlier messages (1)" }));
    expect(screen.getAllByTestId("tool-card")).toHaveLength(41);
  });

  it("preserves an expanded group during live tool updates and exposes running/errors", () => {
    const messages = [tool("r1", "read")];
    const { rerender } = renderMessages(messages, undefined, true);
    const group = screen.getByTestId("tool-group") as HTMLDetailsElement;
    group.open = true;
    fireEvent(group, new Event("toggle"));
    rerender(<MantineProvider><MessageList messages={[...messages, tool("b1", "bash", "running"), tool("w1", "write", "error")]} draft={undefined} compact /></MantineProvider>);
    expect((screen.getByTestId("tool-group") as HTMLDetailsElement).open).toBe(true);
    expect(screen.getByText(/1 running/)).not.toBeNull();
    expect(screen.getByText(/1 failed/)).not.toBeNull();
  });
  it("renders pi.sendMessage custom messages as distinct extension cards", async () => {
    const { container } = renderMessages([
      {
        id: "custom-1",
        role: "custom",
        customType: "pi-memory-md-check",
        text: "# Memory Check\n\nPath: `/tmp/memory`",
      },
    ]);

    const card = screen.getByTestId("custom-message");
    // Marked by a themed accent, not a filled panel: the colour has to follow
    // the primary colour so a later theme changes it in one place.
    expect(card.style.borderLeft).toBe("3px solid var(--mantine-primary-color-filled)");
    expect(card.style.background).toBe("");
    expect(screen.getByText("pi-memory-md-check").style.textTransform).toBe("uppercase");
    expect(await screen.findByRole("heading", { name: "Memory Check" })).not.toBeNull();
    expect(container.querySelector("article[data-testid='custom-message'] .markdown")).not.toBeNull();
  });

  it("preserves whitespace in multi-line notices", async () => {
    const text = "   main (primary)\n   feat/simpler-ui\n * fix/exit-worktree (active)";
    const { container } = renderMessages([{ id: "notice-1", role: "notice", level: "info", text }]);

    const notice = container.querySelector(".markdown-notice");
    expect(notice?.textContent).toBe(text);
    expect(notice?.querySelector("pre")?.textContent).toBe(text);
  });

  it("collapses the reasoning of a finished message and leaves the answer visible", async () => {
    renderMessages([{ id: "a", role: "assistant", text: "The answer", thinking: "The reasoning" }]);
    const panel = screen.getByTestId("thinking-panel") as HTMLDetailsElement;
    expect(panel.open).toBe(false);
    expect(await screen.findByText("The answer")).not.toBeNull();
  });

  it("opens the reasoning while it is still streaming", () => {
    renderMessages([], { runId: "run", text: "", thinking: "Half a thou" });
    const panel = screen.getByTestId("thinking-panel") as HTMLDetailsElement;
    expect(panel.open).toBe(true);
    expect(screen.getByText("Thinking…")).not.toBeNull();
  });

  it("keeps the panel shut once the reader shuts it", () => {
    renderMessages([], { runId: "run", text: "", thinking: "A thought" });
    const panel = screen.getByTestId("thinking-panel") as HTMLDetailsElement;
    panel.open = false;
    fireEvent(panel, new Event("toggle", { bubbles: false }));
    expect(panel.open).toBe(false);
  });

  it("keeps streaming reasoning out of the transcript's live announcements", () => {
    const { container } = renderMessages([], { runId: "run", text: "", thinking: "A long thought" });
    // The transcript is aria-live="polite"; without this the reader hears every
    // token of the reasoning instead of the answer.
    expect(container.querySelector("section[aria-live='polite']")).not.toBeNull();
    expect(screen.getByTestId("thinking-panel").querySelector("[aria-live='off']")).not.toBeNull();
  });

  it("shows no panel for a message without reasoning", () => {
    renderMessages([{ id: "a", role: "assistant", text: "Just an answer" }]);
    expect(screen.queryByTestId("thinking-panel")).toBeNull();
  });
});
