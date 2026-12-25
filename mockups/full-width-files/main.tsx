import { createRoot } from "react-dom/client";
import { createTheme, MantineProvider } from "@mantine/core";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import { Workspace } from "./Workspace";
import "@mantine/core/styles.css";
import "../file-viewer-polish/styles.css";
import "../files-tab-strip/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "true";
if (import.meta.env.DEV) seedAgentationSettings();
const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: "system-ui, sans-serif" });
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <Workspace splitInitially={params.get("state") === "split"}/>
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar"/>}
  </MantineProvider>,
);
