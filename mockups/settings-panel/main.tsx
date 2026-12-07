import React from "react";
import { createRoot } from "react-dom/client";
import { MantineProvider, createTheme } from "@mantine/core";
import { Agentation } from "agentation";
import "@mantine/core/styles.css";
import { SettingsMockup } from "./SettingsMockup";
import "./styles.css";

const theme = createTheme({ primaryColor: "gray", defaultRadius: "sm", fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, sans-serif", fontSizes: { xs: "12px", sm: "13px", md: "14px" } });
createRoot(document.getElementById("root")!).render(
  <MantineProvider defaultColorScheme="dark" theme={theme}>
    <SettingsMockup />
    {import.meta.env.DEV && <Agentation />}
  </MantineProvider>
);
