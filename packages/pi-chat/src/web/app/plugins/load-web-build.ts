import * as React from "react";
import * as JSX from "react/jsx-runtime";
import * as JSXDev from "react/jsx-dev-runtime";
import * as ReactDOM from "react-dom";
import * as Mantine from "@mantine/core";
import * as MantineHooks from "@mantine/hooks";
import type { Plugin } from "@manuelselch/pi-sdk/plugins";

export async function loadWebBuild(token: string): Promise<{ plugin: Plugin<React.ReactNode>; css?: string }> {
  if (!/^[0-9a-f]{32}$/.test(token)) throw new Error("Invalid plugin browser build ID.");
  Object.assign(globalThis, { __piChatPluginShared: { react: React, jsx: JSX, jsxDev: JSXDev, reactDOM: ReactDOM, mantine: Mantine, mantineHooks: MantineHooks } });
  // The endpoint may select a build ID, but never a script origin or URL.
  return import(/* @vite-ignore */ `/api/pi-chat/plugin-builds/${token}/index.js`);
}
