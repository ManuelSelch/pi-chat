import { createRoot } from "react-dom/client";
import { createTheme, MantineProvider } from "@mantine/core";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import { ReviewMockup } from "./ReviewMockup";
import "@mantine/core/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";

const theme = createTheme({
  primaryColor: "blue",
  defaultRadius: "sm",
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  colors: { dark: ["#e5e5ed", "#d4d5dd", "#aaaab8", "#999aa9", "#343540", "#2b2c36", "#22232b", "#1a1b21", "#16171c", "#141519"] },
});
const params = new URLSearchParams(location.search);
if (params.get("embed") === "1") document.body.dataset.devPreview = "";
if (import.meta.env.DEV) seedAgentationSettings();

createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <ReviewMockup initialState={params.get("state")} />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
