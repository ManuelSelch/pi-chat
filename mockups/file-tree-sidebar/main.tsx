import { createRoot } from "react-dom/client";
import { createTheme, MantineProvider } from "@mantine/core";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import { SidebarPreview } from "./SidebarPreview";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "true";
if (import.meta.env.DEV) seedAgentationSettings();

const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: 'system-ui, sans-serif' });
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <SidebarPreview changes={params.get("concept") !== "files"} full={params.get("state") !== "compact"} narrow={params.get("layout") === "narrow"}/>
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar"/>}
  </MantineProvider>,
);
