import { createRoot } from "react-dom/client";
import { createTheme, MantineProvider } from "@mantine/core";
import { Agentation } from "agentation";
import { FolderSheetMockup } from "./FolderSheetMockup";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

if (new URLSearchParams(location.search).get("embed") === "1") document.body.dataset.devPreview = "";
if (import.meta.env.DEV) seedAgentationSettings();

const theme = createTheme({ defaultRadius: "sm", primaryColor: "blue", fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif" });

createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} defaultColorScheme="auto">
    <FolderSheetMockup />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
