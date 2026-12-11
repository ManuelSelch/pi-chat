import { createElement, type ReactNode } from "react";
import { IconClipboardList } from "@tabler/icons-react";
import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import { kaneoContract } from "../contract.js";
import { KaneoProvider } from "./stores/KaneoProvider.js";
import { TasksContainer } from "./containers/TasksContainer.js";
import { TasksHeaderContainer } from "./containers/TasksHeaderContainer.js";

export * from "../contract.js";
export const kaneoUI = {
  Provider: KaneoProvider,
  contributions: [{
    id: "kaneo.tasks",
    placement: "side-panel",
    label: "Tasks",
    Icon: () => createElement(IconClipboardList, { size: 16 }),
    available: context => context.view === "transcript",
    Component: TasksContainer,
    Header: TasksHeaderContainer,
  }],
} satisfies PluginUI<ReactNode>;

export const kaneoPlugin = definePlugin({ id: "kaneo", provides: [kaneoContract], web: () => kaneoUI });
