// @vitest-environment jsdom
import { MantineProvider, VisuallyHidden } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MarkdownPreview, MarkdownViewControl, isMarkdownPath } from "../index.js";
import { MermaidDiagram } from "../MermaidDiagram.js";

const mermaid = vi.hoisted(() => ({ initialize: vi.fn(), render: vi.fn() }));
vi.mock("mermaid", () => ({ default: mermaid }));
afterEach(cleanup);
beforeEach(() => {
  vi.clearAllMocks();
  mermaid.render.mockResolvedValue({ svg: '<svg xmlns="http://www.w3.org/2000/svg"><text>Diagram</text></svg>' });
});
function preview(content: string, theme: "light" | "dark" = "dark") {
  return <MantineProvider forceColorScheme={theme}><MarkdownPreview content={content}/></MantineProvider>;
}

it("renders Markdown, GFM tables/tasks and distinct inline, fenced and unlabelled code", () => {
  const { container } = render(preview('# Heading\n\n**bold** and `inline`\n\n| A | B |\n| - | - |\n| one | two |\n\n- [x] Done\n\n```js\nconst value = "text";\n```\n\n```\nunlabelled\n```'));

  expect(screen.getByRole("heading", { name: "Heading" })).toBeTruthy();
  expect(screen.getByRole("table")).toBeTruthy();
  const checkbox = screen.getByRole("checkbox") as HTMLInputElement;
  expect(checkbox.checked && checkbox.disabled).toBe(true);
  expect(container.querySelector("p > code")?.textContent).toBe("inline");
  expect(container.querySelectorAll("pre > code")).toHaveLength(2);
  expect(container.querySelector(".hljs-keyword")?.textContent).toBe("const");
  expect(container.querySelectorAll("pre pre")).toHaveLength(0);
  expect(mermaid.render).not.toHaveBeenCalled();
});

it("ignores HTML and blocks unsafe/local navigation and all image fetching", () => {
  const { container } = render(preview('<script>alert(1)</script>\n\n<div onclick="bad()">raw</div>\n\n[web](https://example.com) [anchor](#heading) [local](./other.md) [root](/docs) [unsafe](javascript:alert) [protocol](//example.com) [mail](mailto:a@b.com)\n\n![local image](./pic.png) ![remote image](https://example.com/track.png) ![data](data:image/png;base64,abc)'));

  expect(container.querySelector("script, img, [onclick], iframe")).toBeNull();
  const links = Array.from(container.querySelectorAll("a"));
  expect(links.map(link => link.getAttribute("href"))).toEqual(["https://example.com", "#heading"]);
  expect(links[0]?.getAttribute("rel")).toBe("noopener noreferrer");
  expect(screen.getByText("local")).toBeTruthy();
  expect(screen.getByText("local image")).toBeTruthy();
  expect(screen.getByText("remote image")).toBeTruthy();
});

it("does not pass Mermaid image assets or CSS resource loads to the renderer", async () => {
  const { rerender } = render(preview('```mermaid\nflowchart LR\n A@{ img: "https://example.com/image.png" }\n```'));
  await screen.findByRole("alert");
  expect(mermaid.render).not.toHaveBeenCalled();

  rerender(preview('```mermaid\nflowchart LR\n A-->B\n classDef default fill:url(./image.svg)\n```'));
  await screen.findByRole("alert");
  expect(mermaid.render).not.toHaveBeenCalled();
});

it.each(["  --- \r\nconfig: {}", "<  /  B>"])("keeps unsupported static Mermaid as source: %s", async source => {
  render(<MantineProvider><MermaidDiagram source={source} asImage/></MantineProvider>);

  await screen.findByRole("alert");
  expect(mermaid.render).not.toHaveBeenCalled();
});

it("passes tag-like text without a closing bracket to the static renderer", async () => {
  const source = `flowchart LR\n${"<label".repeat(2_000)}`;
  mermaid.render.mockResolvedValueOnce({ svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 10"/>' });

  render(<MantineProvider><MermaidDiagram source={source} asImage/></MantineProvider>);

  expect(await screen.findByRole("img", { name: "Mermaid diagram" })).toBeTruthy();
});

it("recognizes only Markdown path extensions", () => {
  expect(["README.md", "docs/guide.MARKDOWN"].map(isMarkdownPath)).toEqual([true, true]);
  expect(["file.mdx", "file.md.ts", "file.txt"].map(isMarkdownPath)).toEqual([false, false, false]);
});

it("renders Mermaid with unique IDs, strict security and current Mantine theme", async () => {
  const { container, rerender } = render(preview('```mermaid\nflowchart LR\n A-->B\n```\n\n```mermaid\nflowchart LR\n C-->D\n```'));

  await waitFor(() => expect(container.querySelectorAll("svg")).toHaveLength(2));
  expect(mermaid.initialize).toHaveBeenCalledWith(expect.objectContaining({ startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true, theme: "dark" }));
  const ids = mermaid.render.mock.calls.map(call => call[0]);
  expect(new Set(ids).size).toBe(2);
  expect(container.querySelector("pre svg")).toBeNull();
  expect(document.querySelector('[aria-hidden="true"]')).toBeNull();

  rerender(preview('```mermaid\nflowchart LR\n A-->B\n```', "light"));
  await waitFor(() => expect(mermaid.initialize).toHaveBeenLastCalledWith(expect.objectContaining({ theme: "default" })));
});

it("shows source and a neutral error for malformed Mermaid", async () => {
  mermaid.render.mockRejectedValue(new Error("untrusted parser detail"));
  const { container } = render(preview('```mermaid\nbroken diagram\n```'));

  expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Could not render Mermaid diagram.");
  expect(container.querySelector("pre > code")?.textContent).toBe("broken diagram");
  expect(container.textContent).not.toContain("untrusted parser detail");
});

it("recovers after a diagram error and preserves unknown code languages", async () => {
  mermaid.render.mockRejectedValueOnce(new Error("parse"));
  const { container, rerender } = render(preview('```mermaid\nbroken\n```'));
  await screen.findByRole("alert");

  rerender(preview('```mermaid\nflowchart LR; A-->B\n```\n\n```unknown-language\nplain code\n```'));
  await waitFor(() => expect(container.textContent).toContain("Diagram"));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(container.querySelector("pre > code")?.textContent).toBe("plain code\n");
});

it("ignores a pending render after unmount and removes its staging container", async () => {
  let finish!: (value: { svg: string }) => void;
  mermaid.render.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const { container, unmount } = render(preview('```mermaid\npending\n```'));
  await waitFor(() => expect(mermaid.render).toHaveBeenCalledTimes(1));
  expect(document.querySelector('[aria-hidden="true"]')).not.toBeNull();

  unmount();
  expect(document.querySelector('[aria-hidden="true"]')).toBeNull();
  await act(async () => { finish({ svg: '<svg><text>Unmounted</text></svg>' }); });
  expect(container.innerHTML).toBe("");
  expect(document.body.textContent).not.toContain("Unmounted");
});

it("discards stale Mermaid results and cleans up on unmount", async () => {
  let finish!: (value: { svg: string }) => void;
  mermaid.render.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const { container, rerender, unmount } = render(preview('```mermaid\nold\n```'));
  await waitFor(() => expect(mermaid.render).toHaveBeenCalledTimes(1));

  rerender(preview('```mermaid\nnew\n```'));
  await act(async () => { finish({ svg: '<svg><text>Old</text></svg>' }); });
  await waitFor(() => expect(container.textContent).toContain("Diagram"));
  expect(container.textContent).not.toContain("Old");

  unmount();
  expect(container.innerHTML).toBe("");
});

it("offers one labelled view control shared by source and document surfaces", () => {
  const change = vi.fn();
  render(<MantineProvider><MarkdownViewControl label="Markdown view" value="source"
    data={[{ value: "source", label: "Source" }, { value: "preview", label: "Preview" }]} onChange={change}/></MantineProvider>);

  expect(screen.getByRole("radiogroup", { name: "Markdown view" })).toBeTruthy();
  expect((screen.getByRole("radio", { name: "Source" }) as HTMLInputElement).checked).toBe(true);

  fireEvent.click(screen.getByRole("radio", { name: "Preview" }));

  expect(change).toHaveBeenCalledWith("preview");
});
it("keeps icon-only options named without showing a text label", () => {
  const icon = <svg data-testid="view-icon"/>;
  const { container } = render(<MantineProvider><MarkdownViewControl label="Markdown view" value="source"
    data={[{ value: "source", label: "Source", icon }, { value: "preview", label: "Preview", icon }]} onChange={vi.fn()}/></MantineProvider>);

  expect(container.querySelectorAll("[data-testid='view-icon']")).toHaveLength(2);
  expect((screen.getByRole("radio", { name: "Preview" }) as HTMLInputElement).checked).toBe(false);
  // The option label stays the accessible name without being visible.
  expect(screen.getByText("Preview").classList.contains(VisuallyHidden.classes.root!)).toBe(true);
});
