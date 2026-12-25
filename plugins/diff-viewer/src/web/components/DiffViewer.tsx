import { lazy, type ReactNode } from "react";
import { Button, Text } from "@mantine/core";
import type { FileOrganization } from "@manuelselch/pi-code-review/navigation";
import type { ChangedFile, DiffSnapshot } from "../../contract.js";
import type { ReviewActions } from "../hooks/use-review.js";
import type { LoadDocument } from "./DocumentPreview.js";
import { DiffStream } from "./DiffStream.js";

const Renderer=lazy(()=>import("./DiffRenderer.js").then(module=>({default:module.DiffRenderer})));
const noFiles:ChangedFile[]=[];

interface Props {
  scopeKey:string; panelActive?:boolean; header?:ReactNode; filterToolbar?:HTMLElement|null;
  organization:FileOrganization; onOrganizationChange(value:FileOrganization):void;
  review?:ReviewActions; wrap:boolean; snapshot:DiffSnapshot|null; message:string|null; error:boolean;
  onRetry():void; loadDocument?:LoadDocument; onPreviewingChange?(previewing:boolean):void;
}

export function DiffViewer({scopeKey,snapshot,message,error,onRetry,...props}:Props) {
  return <DiffStream {...props} Renderer={Renderer} scopeKey={scopeKey} revisionKey={scopeKey+":"+snapshot?.baseCommit}
    files={snapshot?.files ?? noFiles} empty={<div role={error ? "alert" : "status"} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
      <Text size="sm" c="dimmed">{message ?? "No changes"}</Text>
      {error && <Button variant="default" size="xs" onClick={onRetry}>Retry</Button>}
    </div>}/>;
}
