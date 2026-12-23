import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionIcon, Group, MantineProvider, Paper, Stack, Text, createTheme } from "@mantine/core";
import { IconArrowUp } from "@tabler/icons-react";
import { Agentation } from "agentation";
import mermaid from "mermaid";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const query = new URLSearchParams(location.search);
const light = query.get("scheme") === "light";
const sample = `flowchart TD
  A[Message arrives] --> B{Cached?}
  B -->|Yes| C[Return cached result]
  B -->|No| D[Run request]
  D --> E[Save result]`;
const invalid = "flowchart TD\n  A[Message arrives --> B";

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  suppressErrorRendering: true,
  htmlLabels: false,
  theme: light ? "default" : "dark",
});

function DiagramSource({ source }: { source: string }) {
  return <pre data-element="mermaid-source"><code>{source}</code></pre>;
}

function InlineDiagram({ source }: { source: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const target = host.current;
    let active = true;
    const staging = document.createElement("div");
    staging.style.visibility = "hidden";
    staging.style.position = "absolute";
    staging.setAttribute("aria-hidden", "true");
    document.body.append(staging);
    void mermaid.render("transcript-mockup-diagram", source, staging).then(({ svg }) => {
      if (active && target) target.innerHTML = svg;
    }).catch(() => {
      if (active) setFailed(true);
    }).finally(() => staging.remove());
    return () => { active = false; staging.remove(); };
  }, [source]);
  if (failed) return <div data-element="diagram-error">
    <Text size="sm" c="red" role="alert">Could not render Mermaid diagram.</Text>
    <DiagramSource source={source} />
  </div>;
  return <div className="diagram" data-element="inline-diagram" role="img" aria-label="Message caching flowchart" ref={host}>Rendering diagram…</div>;
}

function TranscriptMockup() {
  const state = query.get("state");
  const streaming = state === "streaming";
  return <div className="shell">
    <header><Text size="sm" fw={600}>Pi Chat</Text><Text size="sm" c="dimmed">Message caching</Text></header>
    <main>
      <Stack gap="md" className="transcript" aria-label="Transcript">
        <Paper className="user-message" radius="lg" px="md" py="sm">Can you diagram how message caching works?</Paper>
        <article className="markdown">
          <Text size="xs" fw={650} c="dimmed" tt="uppercase" lts={1} mb={4}>Pi</Text>
          <p>Here’s how a message moves through the cache:</p>
          {streaming ? <DiagramSource source={sample.split("\n").slice(0, 4).join("\n")} /> : <InlineDiagram source={state === "invalid" ? invalid : sample} />}
          {streaming ? <span className="cursor" aria-label="Response streaming" /> : <p>A cache hit skips the request. A miss runs it and saves the result.</p>}
        </article>
      </Stack>
    </main>
    <footer><Group justify="space-between" className="composer"><Text size="sm" c="dimmed">Message Pi…</Text><ActionIcon aria-label="Send message" disabled radius="xl"><IconArrowUp size={16} /></ActionIcon></Group></footer>
  </div>;
}

if (query.get("embed") === "1") document.body.dataset.devPreview = "";
if (import.meta.env.DEV) seedAgentationSettings();
const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" });
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme={light ? "light" : "dark"}>
    <TranscriptMockup />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
