import { useCallback, useEffect, useMemo } from "react";
import { isStale } from "../../domain/review.js";
import { emptyState, makeScope, useFileViewer } from "../stores/FileViewerProvider.js";

export function useFileViewerPanel() {
  const store=useFileViewer();
  const {host,load,scan,change,begin,send,select,toggle,organization,setOrganization,registerSelectionReader,readTreeScroll,saveTreeScroll}=store;
  const scope=useMemo(()=>makeScope(host.activeSessionId,host.projectPath),[host.activeSessionId,host.projectPath]);
  const state=scope ? store.states[scope.key] ?? emptyState : emptyState;
  const path=state.selected;
  const treeScrollKey=JSON.stringify([scope?.key,organization]);
  const readScroll=useCallback(()=>readTreeScroll(treeScrollKey),[readTreeScroll,treeScrollKey]);
  const saveScroll=useCallback((top:number)=>saveTreeScroll(treeScrollKey,top),[saveTreeScroll,treeScrollKey]);
  useEffect(()=>{if(scope && host.connected) void load(scope,"","directory");},[scope,host.connected,load]);
  const needsFile=!!path && !state.files[path] && !state.loading["file:"+path] && !state.errors["file:"+path];
  useEffect(()=>{if(scope && host.connected && path && needsFile) void load(scope,path,"file");},[scope,path,needsFile,host.connected,load]);
  useEffect(()=>{
    if(scope && host.connected && organization==="categories" && state.categoryFiles===null && !state.scanning && !state.scanError) void scan(scope);
  },[scope,host.connected,organization,state.categoryFiles,state.scanning,state.scanError,scan]);
  const file=path ? state.files[path] : undefined;
  const loading=!!(path && state.loading["file:"+path]);
  const stale=state.comments.filter(comment=>isStale(comment,state.files[comment.path]));
  const waiting=host.sessions.find(session=>session.sessionId===scope?.sessionId)?.status!=="idle";
  const canSend=!!scope && host.connected && !waiting && !state.sending && !state.editor && !!state.comments.length && !stale.length && !Object.entries(state.loading).some(([key,loading])=>key.startsWith("file:") && loading);
  const onBegin=useCallback((line:number)=>{if(scope) begin(scope,line);},[scope,begin]);
  const remove=(id:string)=>{if(scope) change(scope,state=>({...state,comments:state.comments.filter(comment=>comment.id!==id),editor:state.editor?.id===id ? null : state.editor}));};
  return {
    host,scope,state,file,loading,stale,waiting,canSend,organization,registerSelectionReader,readScroll,saveScroll,onOrganizationChange:setOrganization,
    onToggleCategory:(key:string,initial:boolean)=>{if(scope) change(scope,state=>({...state,categoryExpansion:{...state.categoryExpansion,[key]:!(state.categoryExpansion[key] ?? initial)}}));},
    onScanRetry:()=>{if(scope && host.connected) void scan(scope);},
    onBegin,onRemove:remove,
    onSelect:(path:string)=>{if(scope) select(scope,path);},
    onToggle:(path:string)=>{if(scope) toggle(scope,path);},
    onRetry:(path:string)=>{if(scope && host.connected) void load(scope,path,"directory");},
    onRefresh:()=>{
      if(!scope || !host.connected || state.sending) return;
      if(organization==="categories") void scan(scope);
      void load(scope,"","directory");
      for(const path of state.expanded) void load(scope,path,"directory");
      if(state.selected) void load(scope,state.selected,"file");
    },
    onWrap:()=>{if(scope) change(scope,state=>({...state,wrap:!state.wrap}));},
    onDraft:(body:string)=>{if(scope) change(scope,state=>({...state,editor:state.editor ? {...state.editor,body} : null}));},
    onCancel:()=>{if(scope) change(scope,state=>({...state,comments:state.comments.filter(comment=>comment.id!==state.editor?.id || !!comment.body),editor:null}));},
    onSave:()=>{if(scope) change(scope,state=>!state.editor?.body.trim() ? state : {...state,comments:state.comments.map(comment=>comment.id===state.editor!.id ? {...comment,body:state.editor!.body.trim()} : comment),editor:null});},
    onEdit:(id:string)=>{if(scope) change(scope,state=>{
      const comment=state.comments.find(comment=>comment.id===id);
      return !comment || state.editor ? state : {...state,editor:{id,body:comment.body}};
    });},
    onSend:()=>{if(scope && canSend) void send(scope);},
  };
}
