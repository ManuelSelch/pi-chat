import type { ComponentProps } from "react";
import { DiffRenderer } from "../DiffRenderer.js";
import { DiffStream } from "../DiffStream.js";

export function TestDiffStream(props:Omit<ComponentProps<typeof DiffStream>,"Renderer">) {
  return <DiffStream {...props} Renderer={DiffRenderer}/>;
}
