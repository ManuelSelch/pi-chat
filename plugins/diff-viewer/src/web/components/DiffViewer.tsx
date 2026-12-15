import type { FileOrganization } from "@manuelselch/pi-code-review/navigation";
import { Button, Text } from "@mantine/core";
import { lazy, Suspense } from "react";
const DiffStream = lazy(()=>import("./DiffStream.js").then(module=>({default:module.DiffStream})));
import type { DiffSnapshot } from "../../contract.js";
import type { ReviewActions } from "../hooks/use-review.js";
import type { LoadDocument } from "./DocumentPreview.js";

export function DiffViewer({snapshot,message,error,onRetry,wrap,review,organization,onOrganizationChange,loadDocument,onPreviewingChange,treeToolbar,filterToolbar}:{treeToolbar?:HTMLElement|null;filterToolbar?:HTMLElement|null;organization:FileOrganization;onOrganizationChange(value:FileOrganization):void;review?:ReviewActions;wrap:boolean;snapshot:DiffSnapshot|null;message:string|null;error:boolean;onRetry():void;loadDocument?:LoadDocument;onPreviewingChange?(previewing:boolean):void}) {
  if (!snapshot || !snapshot.files.length) return <div role={error ? "alert" : "status"} className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
    <Text size="sm" c="dimmed">{message ?? "No changes"}</Text>
    {error && <Button variant="default" size="xs" onClick={onRetry}>Retry</Button>}
  </div>;
  return <Suspense fallback={<div role="status" className="p-4 text-xs text-(--mantine-color-dimmed)">Loading diff renderer…</div>}><DiffStream treeToolbar={treeToolbar} filterToolbar={filterToolbar} files={snapshot.files} wrap={wrap} review={review} organization={organization} onOrganizationChange={onOrganizationChange} loadDocument={loadDocument} onPreviewingChange={onPreviewingChange}/></Suspense>;
}
