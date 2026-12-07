import { createElement, type ReactNode } from "react";
import { IconFile } from "@tabler/icons-react";
import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import { fileViewerContract } from "../contract.js";
import { FileViewerProvider, useDraftPresence } from "./stores/FileViewerProvider.js";
import { useFileLink } from "./hooks/use-file-link.js";
import { FileViewerContainer } from "./components/FileViewerContainer.js";
export * from "../contract.js";
export const fileViewerUI:PluginUI<ReactNode>={
  Provider:FileViewerProvider,useDraftPresence,useFileLink,
  contributions:[{id:"file-viewer.files",placement:"side-panel",label:"Files",Icon:()=>createElement(IconFile,{size:16}),available:context=>context.view==="transcript",Component:FileViewerContainer}],
};
export const fileViewerPlugin=definePlugin({id:"file-viewer",provides:[fileViewerContract],web:()=>fileViewerUI});
