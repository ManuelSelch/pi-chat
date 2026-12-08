import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import { IconActivity, IconChartHistogram } from "@tabler/icons-react";
import { activityContract } from "../activity/contract.js";
import { ActivityContainer } from "../activity/ui/ActivityContainer.js";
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
  }, {
    id: "token-usage.activity",
    placement: "side-panel",
    label: "Activity",
    Icon: () => createElement(IconActivity, { size: 16 }),
    Component: ActivityContainer,
  }],
};

export const tokenUsagePlugin = definePlugin({
  id: "token-usage",
  provides: [tokenUsageContract, activityContract],
  web: () => tokenUsageUI,
});

export * from "../contract.js";
