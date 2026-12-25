import { isValidElement, memo, type AnchorHTMLAttributes, type MouseEvent, type ReactElement, type ReactNode } from "react";
import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import { MermaidDiagram } from "@manuelselch/pi-code-review/markdown/mermaid";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import remarkMath from "remark-math";
import { remarkDisplayMath } from "../utils/remark-display-math.js";
import { rehypeNoNativeTooltips } from "../utils/rehype-no-native-tooltips.js";
import { localFileTargetFromHref } from "../utils/local-link.js";

const SAFE_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

/**
 * External links are limited to http/https/mailto and open in a new tab.
 * Relative and file:// links are handed to the in-app file action when supplied.
 */
function SafeLink({ href, children, onLocalLink, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { children?: ReactNode; onLocalLink?: (path: string, line?: number, endLine?: number) => void }) {
  const localTarget = href ? localFileTargetFromHref(href) : undefined;
  const localPath = localTarget?.path;
  if (localPath && !onLocalLink) return <span>{children}</span>;
  if (localPath) {
    const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
      if (!onLocalLink) return;
      event.preventDefault();
      if (localTarget?.endLine !== undefined) onLocalLink(localPath, localTarget.line, localTarget.endLine);
      else if (localTarget?.line !== undefined) onLocalLink(localPath, localTarget.line);
      else onLocalLink(localPath);
    };
    return <a href={href} onClick={handleClick} {...rest}>{children}</a>;
  }

  if (href?.startsWith("#")) return <a href={href} {...rest}>{children}</a>;

  let url: URL | undefined;
  try {
    // Rejected local destinations must not fall back to browser-relative navigation.
    url = href ? new URL(href) : undefined;
  } catch {
    url = undefined;
  }
  if (!url || !SAFE_PROTOCOLS.has(url.protocol)) return <span>{children}</span>;
  return (
    <a href={href} rel="noopener noreferrer" target="_blank" {...rest}>
      {children}
    </a>
  );
}

const MermaidFence: NonNullable<Components["pre"]> = ({ children }) => {
  const code = isValidElement(children) && children.type === "code"
    ? children as ReactElement<{ className?: string; children?: string }>
    : null;
  if (code?.props.className?.split(" ").includes("language-mermaid"))
    return <MermaidDiagram asImage source={String(code.props.children ?? "").replace(/\n$/, "")} />;
  return <pre>{children}</pre>;
};

/**
 * Markdown renderer shared by user and assistant text.
 *
 * - GFM: tables, lists, links.
 * - Math: display formulas with `$$ ... $$`, plus Obsidian-style inline
 *   `$...$` when neither delimiter touches whitespace. This renders `$1+1$`
 *   while keeping `$1 $2` and common price text literal.
 * - Raw HTML in the source is dropped by react-markdown (no rehype-raw), so
 *   model output can never inject markup or scripts.
 * - Code fences get highlight.js classes via rehype-highlight.
 */
export const Markdown = memo(function Markdown({ children, disableImages = false, preserveLineBreaks = false, renderMermaid = false, onLocalLink }: { children: string; disableImages?: boolean; preserveLineBreaks?: boolean; renderMermaid?: boolean; onLocalLink?: (path: string, line?: number, endLine?: number) => void }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, [remarkMath, { singleDollarTextMath: false }], remarkDisplayMath, ...(preserveLineBreaks ? [remarkBreaks] : [])]}
      rehypePlugins={[rehypeKatex, [rehypeHighlight, renderMermaid ? { plainText: ["mermaid"] } : {}], rehypeNoNativeTooltips]}
      urlTransform={(url) => /^file:/i.test(url) ? url : defaultUrlTransform(url)}
      components={{ a: (props) => <SafeLink {...props} onLocalLink={onLocalLink} />, ...(renderMermaid ? { pre: MermaidFence } : {}), ...(disableImages ? { img: ({ alt }: { alt?: string }) => <span>{alt ?? ""}</span> } : {}) }}
    >
      {children}
    </ReactMarkdown>
  );
});
