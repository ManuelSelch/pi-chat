import { useMemo, type CSSProperties, type ReactNode } from "react";
import { FancyAnsi } from "fancy-ansi";

const converter = new FancyAnsi({ hyperlinks: { target: "_blank" } });

/** Parse only FancyAnsi's escaped output, never raw widget HTML.
 * React owns the links so plugin actions can be siblings, not injected DOM.
 */
export function WidgetContent({ text, renderLink }: { text: string; renderLink(url: string, label: ReactNode): ReactNode }) {
  const nodes = useMemo(() => {
    const template = document.createElement("template");
    template.innerHTML = converter.toHtml(text);
    return Array.from(template.content.childNodes);
  }, [text]);
  const render = (node: Node, key: number): ReactNode => {
    if (!(node instanceof HTMLElement)) return node.textContent;
    const children = Array.from(node.childNodes).map((child, index) => render(child, index));
    if (node.tagName === "A") return <span key={key}>{renderLink(node.getAttribute("href")!, children)}</span>;
    const style = Object.fromEntries(Array.from(node.style).map(name => [
      name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()), node.style.getPropertyValue(name),
    ])) as CSSProperties;
    return <span key={key} style={style}>{children}</span>;
  };
  return <span>{nodes.map((node, index) => render(node, index))}</span>;
}
