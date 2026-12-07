import { isValidElement, type ReactElement } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { MermaidDiagram } from "./MermaidDiagram.js";

export interface MarkdownPreviewProps { content: string }

function safeLink(url: string): string {
  if (url.startsWith("#")) return url;
  if (!/^https?:\/\//i.test(url)) return "";
  try {
    const parsed = new URL(url);
    if (!parsed.hostname || parsed.username || parsed.password) return "";
    return url;
  } catch {
    return "";
  }
}

const components: Components = {
  a: ({ href, children }) => href
    ? <a href={href} target={href.startsWith("#") ? undefined : "_blank"} rel="noopener noreferrer">{children}</a>
    : <span>{children}</span>,
  // No document asset resolver: even remote images must not create tracking requests.
  img: ({ alt }) => <span className="pi-markdown-asset">{alt || "Image"}</span>,
  pre: ({ children }) => {
    const child = isValidElement(children)
      ? children as ReactElement<{ className?: string; children?: string }>
      : null;
    if (child?.props.className?.split(" ").includes("language-mermaid"))
      return <MermaidDiagram source={String(child.props.children ?? "").replace(/\n$/, "")}/>;
    return <pre>{children}</pre>;
  },
  table: ({ children }) => <div className="pi-markdown-table"><table>{children}</table></div>,
};

/** Read-only document rendering; review comments remain owned by source viewers. */
export function MarkdownPreview({ content }: MarkdownPreviewProps) {
  return <article className="pi-markdown">
    <ReactMarkdown skipHtml remarkPlugins={[remarkGfm]}
      rehypePlugins={[[rehypeHighlight, { ignoreMissing: true, plainText: ["mermaid"] }]]}
      urlTransform={(url, key) => key === "href" ? safeLink(url) : ""}
      components={components}>{content}</ReactMarkdown>
  </article>;
}
