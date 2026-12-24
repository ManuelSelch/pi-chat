import { IconActivity, IconChartHistogram, IconTerminal2 } from "@tabler/icons-react";

export const pluginViews = [
  { id: "activity", label: "Activity", Icon: IconActivity },
  { id: "usage", label: "Usage", Icon: IconChartHistogram },
  { id: "terminal", label: "Terminal", Icon: IconTerminal2 },
] as const;

export type PluginView = typeof pluginViews[number]["id"];
