import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme } from "@mantine/core";
import { Agentation } from "agentation";
import "@mantine/core/styles.css";
import { Mockup } from "./Mockup";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import "./styles.css";
import "../dev-toolbar/embed.css";

const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "1";
if (import.meta.env.DEV) seedAgentationSettings();

const theme = createTheme({ primaryColor: "blue", defaultRadius: "sm", fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif" });
createRoot(document.getElementById("root")!).render(
  <MantineProvider forceColorScheme="dark" theme={theme}>
    <Mockup state={params.get("state")} />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
