import { createRoot } from "react-dom/client";
import { createTheme, MantineProvider } from "@mantine/core";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import { WorkspaceMockup } from "./WorkspaceMockup";
import "@mantine/core/styles.css";
import "../file-viewer-polish/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "true";
if (import.meta.env.DEV) seedAgentationSettings();

const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: "system-ui, sans-serif", fontFamilyMonospace: '"SFMono-Regular", Consolas, monospace' });
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <WorkspaceMockup state={params.get("state")} />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
