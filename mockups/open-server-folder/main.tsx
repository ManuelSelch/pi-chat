import { createRoot } from "react-dom/client";
import { createTheme, MantineProvider } from "@mantine/core";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import { ServerFolderMockup } from "./ServerFolderMockup";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "";
if (import.meta.env.DEV) seedAgentationSettings();

const theme = createTheme({
  defaultRadius: "sm",
  primaryColor: "blue",
  fontFamily: "-apple-system, BlinkMacSystemFont, system-ui, sans-serif",
});

createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme={params.get("appearance") === "light" ? "light" : "dark"}>
    <ServerFolderMockup initialState={params.get("state")} />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
