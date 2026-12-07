import { useEffect, useRef, useState } from "react";
import { useComputedColorScheme, useMantineTheme } from "@mantine/core";

let diagramNumber = 0;
// Mermaid configuration is global. Serialize initialization and rendering across instances.
let renderQueue: Promise<void> = Promise.resolve();

export function MermaidDiagram({ source }: { source: string }) {
  const theme = useMantineTheme();
  const colorScheme = useComputedColorScheme("light");
  const element = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let staging: HTMLDivElement | undefined;
    setFailed(false);
    const target = element.current;
    if (target) target.textContent = "Rendering diagram…";

    renderQueue = renderQueue.then(async () => {
      try {
        // Mermaid can fetch image shapes during layout, before producing SVG.
        // This preview has no asset resolver; resource-bearing diagrams stay as source.
        if (/\bimg\s*:|<\s*(?:img|image)\b|!\[[^\]]*\]\s*\(|\burl\s*\(|@import/i.test(source))
          throw new Error("Diagram assets are unsupported");
        const { default: mermaid } = await import("mermaid");
        if (!active) return;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          suppressErrorRendering: true,
          secure: ["secure", "securityLevel", "startOnLoad", "maxTextSize", "suppressErrorRendering", "maxEdges", "themeCSS", "fontFamily"],
          theme: colorScheme === "dark" ? "dark" : "default",
          fontFamily: theme.fontFamily,
        });
        // Give Mermaid its own container so errors and temporary nodes never escape it.
        staging = document.createElement("div");
        staging.style.visibility = "hidden";
        staging.style.position = "absolute";
        staging.setAttribute("aria-hidden", "true");
        document.body.append(staging);
        const { svg } = await mermaid.render(`pi-markdown-diagram-${++diagramNumber}`, source, staging);
        if (active && target) target.innerHTML = svg;
      } catch {
        if (active) setFailed(true);
      } finally {
        staging?.remove();
      }
    });
    return () => {
      active = false;
      staging?.remove();
      target?.replaceChildren();
    };
  }, [source, colorScheme, theme.fontFamily]);

  // Keep the render target mounted so a corrected diagram can replace an error.
  return <div className="pi-markdown-diagram-block">
    <div className="pi-markdown-diagram" ref={element} role="img" aria-label="Mermaid diagram" hidden={failed}/>
    {failed && <div className="pi-markdown-diagram-error">
      <p role="alert">Could not render Mermaid diagram.</p>
      <pre><code>{source}</code></pre>
    </div>}
  </div>;
}
