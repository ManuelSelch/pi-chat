import { useEffect, useRef, useState } from "react";
import { useComputedColorScheme, useMantineTheme } from "@mantine/core";

let diagramNumber = 0;
// Mermaid configuration is global. Serialize initialization and rendering across instances.
let renderQueue: Promise<void> = Promise.resolve();

// Reject document settings, resource/style functions and markup before live layout.
const STATIC_FRONT_MATTER = /^\s*---[\t ]*\r?\n/;
const STATIC_UNSUPPORTED = /%%\{|\bimg["']?\s*:|\b(?:image-set|image|src)\s*\(|\\/i;
const STATIC_MAX_TEXT_SIZE = 20_000;

function hasUnsupportedStaticSource(source: string): boolean {
  if (STATIC_FRONT_MATTER.test(source) || STATIC_UNSUPPORTED.test(source)) return true;
  // Any tag opening before the last closing bracket is markup. Search for
  // the bracket once rather than scanning the suffix for every possible tag.
  const tag = /<\s*(?:\/\s*)?[a-z]/i.exec(source);
  return tag !== null && tag.index < source.lastIndexOf(">");
}

function flatThemeVariables(dark: boolean) {
  const surface = dark ? "#202127" : "#ffffff";
  const ink = dark ? "#ffffff" : "#252731";
  return {
    darkMode: dark,
    background: surface,
    primaryColor: surface,
    primaryTextColor: ink,
    primaryBorderColor: ink,
    mainBkg: surface,
    nodeBorder: ink,
    lineColor: ink,
    textColor: ink,
  };
}

function imageSize(svg: string): { width: number; height: number } {
  const root = new DOMParser().parseFromString(svg, "image/svg+xml").documentElement;
  const [, , width, height] = root.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number) ?? [];
  if (root.localName !== "svg" || !width || !height || !Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0)
    throw new Error("Missing diagram dimensions");
  return { width, height };
}

export function MermaidDiagram({ source, asImage = false }: { source: string; asImage?: boolean }) {
  const theme = useMantineTheme();
  const colorScheme = useComputedColorScheme("light");
  const element = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [image, setImage] = useState<{ src: string; width: number; height: number }>();

  useEffect(() => {
    let active = true;
    let staging: HTMLDivElement | undefined;
    setFailed(false);
    setImage(undefined);
    const target = element.current;
    if (target) target.textContent = "Rendering diagram…";

    renderQueue = renderQueue.then(async () => {
      try {
        if (!active) return;
        if (asImage && (source.length > STATIC_MAX_TEXT_SIZE || hasUnsupportedStaticSource(source)))
          throw new Error("Unsupported transcript diagram");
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
          fontFamily: theme.fontFamily,
          ...(asImage ? {
            theme: "base",
            look: "classic",
            themeVariables: flatThemeVariables(colorScheme === "dark"),
            htmlLabels: false,
            maxTextSize: STATIC_MAX_TEXT_SIZE,
            maxEdges: 200,
          } : { theme: colorScheme === "dark" ? "dark" : "default" }),
        });
        // Give Mermaid its own container so errors and temporary nodes never escape it.
        staging = document.createElement("div");
        staging.style.visibility = "hidden";
        staging.style.position = "absolute";
        staging.setAttribute("aria-hidden", "true");
        document.body.append(staging);
        const { svg } = await mermaid.render(`pi-markdown-diagram-${++diagramNumber}`, source, staging);
        if (!active) return;
        // An SVG in an image cannot navigate, run scripts or load external resources.
        if (asImage) setImage({ ...imageSize(svg), src: `data:image/svg+xml,${encodeURIComponent(svg)}` });
        else if (target) target.innerHTML = svg;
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
  }, [source, colorScheme, theme.fontFamily, asImage]);

  // Keep the preview's SVG target mounted so a corrected diagram can replace an error.
  return <div className="pi-markdown-diagram-block">
    {asImage ? (!failed && <div className="pi-markdown-diagram">
      {image ? <img {...image} alt="Mermaid diagram" onError={() => setFailed(true)} /> : "Rendering diagram…"}
    </div>) : <div className="pi-markdown-diagram" ref={element} role="img" aria-label="Mermaid diagram" hidden={failed}/>}
    {failed && <div className="pi-markdown-diagram-error">
      <p role="alert">Could not render Mermaid diagram.</p>
      <pre><code>{source}</code></pre>
    </div>}
  </div>;
}
