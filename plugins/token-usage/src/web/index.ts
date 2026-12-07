import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import { IconChartHistogram } from "@tabler/icons-react";
import { createElement, type ReactNode } from "react";
import { tokenUsageContract } from "../contract.js";
import { TokenUsageProvider } from "./stores/TokenUsageProvider.js";
import { UsagePanel } from "./components/UsagePanel.js";

export const tokenUsageUI: PluginUI<ReactNode> = {
  Provider: TokenUsageProvider,
  contributions: [{
    id: "token-usage.usage",
    placement: "side-panel",
    label: "Usage",
    Icon: () => createElement(IconChartHistogram, { size: 16 }),
    Component: UsagePanel,
  }],
};

export const tokenUsagePlugin = definePlugin({
  id: "token-usage",
  provides: [tokenUsageContract],
  web: () => tokenUsageUI,
});

export * from "../contract.js";
