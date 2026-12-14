import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme } from "@mantine/core";
import { Agentation } from "agentation";
import { seedAgentationSettings } from "../dev-toolbar/agentation-settings";
import "@mantine/core/styles.css";
import "../token-usage-weekly/styles.css";
import "../activity-duration-polish/styles.css";
import "./styles.css";
import "../dev-toolbar/embed.css";
import { OtherProjectsMockup } from "./OtherProjectsMockup";

if (import.meta.env.DEV) seedAgentationSettings();
const theme = createTheme({
  primaryColor: "gray", defaultRadius: "sm",
  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  colors: { dark: ["#e5e5ed","#e5e5ed","#999aa9","#999aa9","#30313b","#282933","#202127","#18191e","#141519","#141519"] },
});
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <OtherProjectsMockup />
    {import.meta.env.DEV && <Agentation className="mockup-annotation-toolbar" />}
  </MantineProvider>,
);
