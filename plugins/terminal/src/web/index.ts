import { createElement, type ReactNode } from "react";
import { IconTerminal2 } from "@tabler/icons-react";
import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import "@xterm/xterm/css/xterm.css";
import { TerminalProvider, useTerminalOverlayOpen } from "./stores/TerminalProvider.js";
import { TerminalHeader, TerminalOverlay, TerminalPanel } from "./components/TerminalPanel.js";

export const terminalUI = {
  Provider: TerminalProvider,
  Overlay: TerminalOverlay,
  useOverlayOpen: useTerminalOverlayOpen,
  contributions: [{
    id: "terminal.panel",
    placement: "side-panel",
    label: "Terminal",
    Icon: () => createElement(IconTerminal2, { size: 16 }),
    available: context => context.view === "transcript",
    Component: TerminalPanel,
    Header: TerminalHeader,
  }],
} satisfies PluginUI<ReactNode>;

export const terminalPlugin = definePlugin({ id: "terminal", web: () => terminalUI });
