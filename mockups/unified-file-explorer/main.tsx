import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";
import { createRoot } from "react-dom/client";
import { createTheme, MantineProvider } from "@mantine/core";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import { Workspace } from "./Workspace";

const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "true";
if (import.meta.env.DEV) seedAgentationSettings();

const theme = createTheme({ primaryColor: "blue", defaultRadius: "sm", fontFamily: "system-ui, sans-serif" });
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <Workspace splitInitially={params.get("state") === "split"} clean={params.get("state") === "clean"} slimRail={params.get("concept") === "slim-rail"}/>
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar"/>}
  </MantineProvider>,
);
