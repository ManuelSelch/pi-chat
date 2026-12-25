import { useCallback, useEffect, useState, type ReactNode } from "react";
import type { PluginSidePanelProps } from "@manuelselch/pi-sdk/plugins";
import { ViewOptions } from "@manuelselch/pi-code-review/navigation";
import { diffViewerContract } from "../../contract.js";
import type { LoadDocument } from "./DocumentPreview.js";
import { useDiffData } from "../hooks/use-diff-data.js";
import { useCommitOptions } from "../hooks/use-commit-options.js";
import { ComparisonControls } from "./ComparisonControls.js";
import { DiffViewer } from "./DiffViewer.js";
import { useReview } from "../hooks/use-review.js";
import { ReviewFooter } from "./ReviewFooter.js";

export function DiffViewerContainer({ renderToolbar, RefreshAction }: PluginSidePanelProps<ReactNode>) {
  const [wrap,setWrap] = useState(true);
  const [treeToolbar,setTreeToolbar] = useState<HTMLSpanElement|null>(null);
  const [filterToolbar,setFilterToolbar] = useState<HTMLDivElement|null>(null);
  const [previewing,setPreviewing] = useState(false);
  const data = useDiffData();
  const commits = useCommitOptions(data.revision);
  const {host,context,diff,comparison,preferences,update} = data;
  useEffect(()=>{
    if (preferences.mode!=="branch" || preferences.branch || context.status!=="ready") return;
    const base = context.value.defaultBranch ?? context.value.suggestedBranches[0];
    if (base) update({branch:base});
  },[preferences.mode,preferences.branch,context,update]);
  useEffect(()=>{
    if (preferences.mode!=="commit" || preferences.commit || commits.status!=="ready") return;
    const latest = commits.value.commits[0];
    if (latest) update({commit:latest.sha,commitSubject:latest.subject});
  },[preferences.mode,preferences.commit,commits,update]);
  const {connected,projectPath,request} = host;
  const available = connected && !!projectPath;
  const snapshot = available && comparison && diff.status==="ready" ? diff.value : null;
  const review = useReview(snapshot,comparison);
  const loadDocument=useCallback<LoadDocument>(async(path,side,signal)=>{
    if (!connected || !projectPath || !comparison || !snapshot) throw new Error("Reconnect and refresh changes to preview this document.");
    const result=await request(client=>client.plugin(diffViewerContract).document({projectPath,comparison,baseCommit:snapshot.baseCommit,path,side},{signal}));
    if (!result.ok) throw new Error(result.error.message);
    return result.value;
  },[connected,projectPath,request,comparison,snapshot]);
  const message = !host.projectPath ? "Open a project to view its changes." : !host.connected ? "Reconnect to load changes." :
    context.status==="error" ? context.message : !comparison ? `Select a ${data.preferences.mode}.` :
    diff.status==="error" ? diff.message : diff.status==="loading" ? "Loading changes…" : null;
  const failed = available && (context.status==="error" || (!!comparison && diff.status==="error"));
  const loading = available && (context.status==="loading" || (!!comparison && diff.status==="loading"));
  return <>
    {renderToolbar(<span className="contents" ref={setTreeToolbar}/>, "start")}
    {renderToolbar(<>
      <ViewOptions wrap={wrap} onToggleWrap={()=>setWrap(current=>!current)} previewing={previewing}/>
      <RefreshAction label="Refresh changes" retryLabel="Retry changes" disabled={!available}
        state={failed ? "error" : loading ? "loading" : "idle"} onRefresh={data.refresh}/>
    </>)}
    <ComparisonControls context={context} preferences={data.preferences} update={data.update} commits={commits} disabled={!available} filterToolbarRef={setFilterToolbar}/>
    <DiffViewer treeToolbar={treeToolbar} filterToolbar={filterToolbar} key={JSON.stringify([host.activeSessionId,host.projectPath,comparison,snapshot?.baseCommit])} wrap={wrap} snapshot={snapshot} review={review} organization={data.organization} onOrganizationChange={data.setOrganization} loadDocument={loadDocument} onPreviewingChange={setPreviewing} message={message} error={failed} onRetry={data.refresh}/>
    <ReviewFooter review={review}/>
  </>;
}
