import { useCallback, useState } from "react";
import type { ChangedFile } from "../../contract.js";
import { useRemoteQuery } from "../hooks/use-remote-query.js";
import { DocumentPreview, type DocumentSide, type LoadDocument } from "./DocumentPreview.js";

export function DocumentPreviewContainer({file,loadDocument,onDiff}:{file:ChangedFile;loadDocument:LoadDocument;onDiff():void}) {
  const [side,setSide]=useState<DocumentSide>("after");
  const [attempt,setAttempt]=useState(0);
  const load=useCallback((signal:AbortSignal)=>loadDocument(file.path,side,signal),[loadDocument,file.path,side]);
  const result=useRemoteQuery(JSON.stringify([file.path,file.patch,side,attempt]),true,load);
  return <DocumentPreview file={file} side={side} onSide={setSide} onDiff={onDiff} result={result} onRetry={()=>setAttempt(value=>value+1)}/>;
}
