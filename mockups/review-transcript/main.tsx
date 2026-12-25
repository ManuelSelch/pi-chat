import { MantineProvider, createTheme } from "@mantine/core";
import { Agentation } from "agentation";
import { createRoot } from "react-dom/client";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import { ReviewMessage } from "./ReviewMessage";
import { examples } from "./examples";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "true";
if (import.meta.env.DEV) seedAgentationSettings();

const kind = params.get("state") === "file" ? "file" : "diff";
const theme = createTheme({
  primaryColor: "gray",
  defaultRadius: "md",
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  fontFamilyMonospace: '"SFMono-Regular", Consolas, monospace',
});

createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <main className="transcript">
      <ReviewMessage kind={kind} files={examples[kind]} />
    </main>
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
