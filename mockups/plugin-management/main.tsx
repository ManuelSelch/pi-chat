import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme } from "@mantine/core";
import { Agentation } from "agentation";
import { PluginSettingsMockup } from "./PluginSettingsMockup";
import "@mantine/core/styles.css";
import "./styles.css";

const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' });
createRoot(document.getElementById("root")!).render(
  <MantineProvider theme={theme} forceColorScheme="dark">
    <PluginSettingsMockup/>
    {import.meta.env.DEV && <Agentation/>}
  </MantineProvider>,
);
