import { createRoot } from "react-dom/client";
import { Group, MantineProvider, Stack, Text } from "@mantine/core";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "";
if (import.meta.env.DEV) seedAgentationSettings();
const split = params.get("concept") === "split";
function Mark({ size }: { size: number }) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path fill="#f47770" d="M12 16h40v8H12z" />
    <path fill="#429fc6" d={split ? "M19 28h9v17l-9 7z" : "M19 24h8v21l-8 7z"} />
    <path fill="#f2ba42" d={split ? "M36 28h9v11h7v9H36z" : "M35 24h9v15h8v9H35z"} />
  </svg>;
}

function Preview() {
  return <main className="specimen">
    <Stack gap={10} align="center">
      <div className="icon-tile" data-element="Large macOS app icon"><Mark size={152} /></div>
      <Text size="xs" c="dimmed">App icon</Text>
    </Stack>
    <Group gap={26} justify="center">
      <Stack gap={8} align="center"><div className="icon-tile dock-size" data-element="Dock icon"><Mark size={49} /></div><Text size="xs" c="dimmed">Dock</Text></Stack>
      <Stack gap={8} align="center"><div className="tab" data-element="Browser favicon"><Mark size={18} /><span>Pi Chat</span></div><Text size="xs" c="dimmed">Browser tab</Text></Stack>
    </Group>
    <div className="window" data-element="Untitled macOS window">
      <header className="titlebar" aria-label="Window controls"><span/><span/><span/></header>
      <div className="workspace"><aside>Projects</aside><section>Workspace</section></div>
    </div>
  </main>;
}

const root = createRoot(document.getElementById("root")!);
if (import.meta.hot) import.meta.hot.dispose(() => root.unmount());
root.render(
  <MantineProvider forceColorScheme={params.get("state") === "dark" ? "dark" : "light"}>
    <Preview />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
