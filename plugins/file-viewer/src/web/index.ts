import { createElement, type ReactNode } from "react";
import { IconFile } from "@tabler/icons-react";
import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import { fileViewerContract } from "../contract.js";
import { FileViewerProvider, useDraftPresence } from "./stores/FileViewerProvider.js";
import { useFileLink } from "./hooks/use-file-link.js";
import { useFileTabs } from "./hooks/use-file-tabs.js";
import { FilesAgentAccess } from "./components/FilesAgentAccess.js";
import { FileViewerContainer } from "./components/FileViewerContainer.js";
export * from "../contract.js";
export const fileViewerUI:PluginUI<ReactNode>={
  Provider:FileViewerProvider,useDraftPresence,useFileLink,
  contributions:[{id:"file-viewer.files",placement:"side-panel",label:"Files",pinned:true,useTabs:useFileTabs,Icon:()=>createElement(IconFile,{size:16}),available:context=>context.view==="transcript",Component:FileViewerContainer},
    {id:"file-viewer.agent-access",placement:"settings.agent-access",Component:FilesAgentAccess}],
};
export const fileViewerPlugin=definePlugin({id:"file-viewer",provides:[fileViewerContract],web:()=>fileViewerUI});
