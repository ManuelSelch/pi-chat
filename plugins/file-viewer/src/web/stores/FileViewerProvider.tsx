import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from "react";
import type { PluginUIHost, PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import type { FileEntry, FileSnapshot } from "../../contract.js";
import { fileViewerContract } from "../../contract.js";
import { createComment, formatReview, isStale, reviewScope, type FileComment, type CommentEditor } from "../../domain/review.js";
import type { FileOrganization } from "@manuelselch/pi-code-review/navigation";
import { sendReview } from "@manuelselch/pi-code-review/delivery";

export interface Scope {key:string;sessionId:string;projectPath:string}
export interface ViewerState {
  selected:string|null; preview:string|null; kept:string[]; categoryExpansion:Record<string,boolean>; target:{line:number;endLine?:number;revision:number}|null; expanded:string[]; directories:Record<string,FileEntry[]>;
  files:Record<string,FileSnapshot>; loading:Record<string,boolean>; errors:Record<string,string>;
  categoryFiles:FileEntry[]|null; scanning:boolean; scanError:string|null;
  comments:FileComment[]; editor:CommentEditor|null; sending:boolean; error:string|null; wrap:boolean;
}
export const emptyState:ViewerState={selected:null,preview:null,kept:[],categoryExpansion:{},target:null,expanded:[],directories:{},categoryFiles:null,scanning:false,scanError:null,files:{},loading:{},errors:{},comments:[],editor:null,sending:false,error:null,wrap:true};
type Update=(state:ViewerState)=>ViewerState;
function openTab(state:ViewerState,path:string):Pick<ViewerState,"selected"|"preview"> {
  return {selected:path,preview:state.kept.includes(path) ? state.preview : path};
}
function useViewerStore(host:PluginUIHost) {
  const [organizations,setOrganizations]=useState<Record<string,FileOrganization>>({});
  const [states,setStates]=useState<Record<string,ViewerState>>({});
  const current=useRef(states);
  const hostRef=useRef(host);hostRef.current=host;
  const versions=useRef(new Map<string,number>());
  const navigationVersions=useRef(new Map<string,number>());
  const selectionReaders=useRef(new Map<string,()=>string>());
  const treeScroll=useRef(new Map<string,number>());
  const readTreeScroll=useCallback((key:string)=>treeScroll.current.get(key) ?? 0,[]);
  const saveTreeScroll=useCallback((key:string,top:number)=>{treeScroll.current.set(key,top);},[]);
  const readSelection=useCallback((scope:Scope)=>selectionReaders.current.get(scope.key)?.() ?? "",[]);
  const registerSelectionReader=useCallback((scope:Scope,read:()=>string)=>{
    selectionReaders.current.set(scope.key,read);
    return ()=>{if(selectionReaders.current.get(scope.key)===read) selectionReaders.current.delete(scope.key);};
  },[]);
  const update=useCallback((scope:Scope,change:Update)=>{
    const next={...current.current,[scope.key]:change(current.current[scope.key] ?? emptyState)};
    current.current=next;setStates(next);
  },[]);
  const read=useCallback(async(scope:Scope,path:string)=>{
    const result=await hostRef.current.request(client=>client.plugin(fileViewerContract).read({sessionId:scope.sessionId,path}));
    if(!result.ok) throw new Error(result.error.message);
    return result.value;
  },[]);
  const load=useCallback(async(scope:Scope,path:string,kind:"file"|"directory")=>{
    if(kind==="file" && current.current[scope.key]?.sending) return;
    const query=kind+":"+path;
    const key=JSON.stringify([scope.key,query]);
    const version=(versions.current.get(key) ?? 0)+1;versions.current.set(key,version);
    update(scope,state=>({...state,loading:{...state.loading,[query]:true},errors:{...state.errors,[query]:""}}));
    try {
      if(kind==="file") {
        const file=await read(scope,path);
        if(versions.current.get(key)!==version) return;
        update(scope,state=>({...state,files:{...state.files,[path]:file}}));
      } else {
        const result=await hostRef.current.request(client=>client.plugin(fileViewerContract).list({sessionId:scope.sessionId,path}));
        if(!result.ok) throw new Error(result.error.message);
        if(versions.current.get(key)!==version) return;
        update(scope,state=>({...state,directories:{...state.directories,[path]:result.value}}));
      }
    } catch(error) {
      if(versions.current.get(key)!==version) return;
      update(scope,state=>{
        const files={...state.files};if(kind==="file") delete files[path];
        return {...state,files,errors:{...state.errors,[query]:error instanceof Error ? error.message : String(error)}};
      });
    } finally {
      if(versions.current.get(key)===version) update(scope,state=>({...state,loading:{...state.loading,[query]:false}}));
    }
  },[read,update]);
  const scan=useCallback(async(scope:Scope)=>{
    if(current.current[scope.key]?.scanning) return;
    update(scope,state=>({...state,scanning:true,scanError:null}));
    try {
      const result=await hostRef.current.request(client=>client.plugin(fileViewerContract).scan({sessionId:scope.sessionId}));
      if(!result.ok) throw new Error(result.error.message);
      update(scope,state=>({...state,categoryFiles:result.value}));
    } catch(error) {
      update(scope,state=>({...state,categoryFiles:null,scanError:error instanceof Error ? error.message : String(error)}));
    } finally {update(scope,state=>({...state,scanning:false}));}
  },[update]);
  const cancelNavigation=useCallback((scope:Scope)=>{
    const revision=(navigationVersions.current.get(scope.key) ?? 0)+1;
    navigationVersions.current.set(scope.key,revision);
    return revision;
  },[]);
  const select=useCallback((scope:Scope,path:string|null)=>{
    cancelNavigation(scope);
    update(scope,state=>({...state,...(path===null ? {selected:null} : openTab(state,path)),target:null}));
    if(path!==null) void load(scope,path,"file");
  },[cancelNavigation,load,update]);
  const keepTab=useCallback((scope:Scope,path:string)=>update(scope,state=>state.preview===path
    ? {...state,kept:[...state.kept,path],preview:null} : state),[update]);
  const closeTab=useCallback((scope:Scope,path:string)=>{
    const state=current.current[scope.key] ?? emptyState;
    if(state.selected===path) cancelNavigation(scope);
    update(scope,state=>{
      const paths=state.preview===null ? state.kept : [...state.kept,state.preview];
      const index=paths.indexOf(path);
      if(index===-1) return state;
      const active=state.selected===path;
      return {...state,kept:state.kept.filter(item=>item!==path),preview:state.preview===path ? null : state.preview,
        selected:active ? paths[index-1] ?? null : state.selected,target:active ? null : state.target};
    });
  },[cancelNavigation,update]);
  const navigate=useCallback(async(scope:Scope,path:string,line?:number,endLine?:number,accept?:(file:FileSnapshot)=>boolean)=>{
    if(current.current[scope.key]?.sending) throw new Error("Wait for review delivery before opening another file.");
    const previousPreview=current.current[scope.key]?.preview ?? null;
    const revision=cancelNavigation(scope);
    const query="file:"+path;
    const requestKey=JSON.stringify([scope.key,query]);
    const version=(versions.current.get(requestKey) ?? 0)+1;versions.current.set(requestKey,version);
    const target=line!==undefined ? {line,endLine,revision} : null;
    if(!accept) update(scope,state=>({...state,...openTab(state,path),target,
      loading:{...state.loading,[query]:true},errors:{...state.errors,[query]:""}}));
    try {
      const file=await read(scope,path);
      if(navigationVersions.current.get(scope.key)!==revision || (accept && (current.current[scope.key]?.sending || !accept(file)))) return;
      const parents=file.path.split("/").slice(0,-1).map((_,index,parts)=>parts.slice(0,index+1).join("/"));
      update(scope,state=>{
        const kept=[...new Set(state.kept.map(item=>!accept && item===path ? file.path : item))];
        const preview=!accept && state.preview===path && kept.includes(file.path)
          ? previousPreview!==null && !kept.includes(previousPreview) ? previousPreview : null
          : state.preview;
        return {...state,kept,...openTab({...state,kept,preview},file.path),target,files:{...state.files,[file.path]:file},
          expanded:[...new Set([...state.expanded,...parents])],errors:{...state.errors,["file:"+file.path]:""}};
      });
      for(const parent of parents) void load(scope,parent,"directory");
      return file;
    } catch(error) {
      if(accept || navigationVersions.current.get(scope.key)!==revision) return;
      update(scope,state=>{
        const files={...state.files};delete files[path];
        return {...state,files,errors:{...state.errors,[query]:error instanceof Error ? error.message : String(error)}};
      });
    } finally {
      if(versions.current.get(requestKey)===version) update(scope,state=>({...state,loading:{...state.loading,[query]:false}}));
    }
  },[cancelNavigation,read,load,update]);
  const toggle=useCallback((scope:Scope,path:string)=>{
    const state=current.current[scope.key] ?? emptyState;
    update(scope,current=>({...current,expanded:current.expanded.includes(path) ? current.expanded.filter(value=>value!==path) : [...current.expanded,path]}));
    if(!state.expanded.includes(path) && !state.directories[path] && !state.loading["directory:"+path]) void load(scope,path,"directory");
  },[load,update]);
  const change=useCallback((scope:Scope,apply:Update)=>update(scope,state=>state.sending ? state : apply(state)),[update]);
  const begin=useCallback((scope:Scope,line:number)=>{
    const state=current.current[scope.key] ?? emptyState;
    const file=state.selected && state.files[state.selected];
    if(!file || state.sending || state.editor || state.loading["file:"+state.selected]) return;
    const existing=state.comments.find(comment=>comment.path===file.path && comment.line===line && comment.hash===file.hash);
    const comment=existing ?? createComment(crypto.randomUUID(),file,line);
    change(scope,state=>({...state,comments:existing ? state.comments : [...state.comments,comment],editor:{id:comment.id,body:comment.body},error:null}));
  },[change]);
  const send=useCallback(async(scope:Scope)=>{
    const state=current.current[scope.key] ?? emptyState;
    const host=hostRef.current;
    const idle=host.sessions.find(session=>session.sessionId===scope.sessionId)?.status==="idle";
    if(state.sending || state.editor || Object.entries(state.loading).some(([key,loading])=>key.startsWith("file:") && loading) || !state.comments.length || !host.connected || !idle || state.comments.some(comment=>isStale(comment,state.files[comment.path]))) return;
    const batch=state.comments;
    // Lock synchronously in the provider, before any await or panel unmount.
    update(scope,state=>({...state,sending:true,error:null}));
    try {
      const paths=[...new Set(batch.map(comment=>comment.path))];
      const snapshots=await Promise.all(paths.map(async path=>{
        try {return {path,file:await read(scope,path)};}
        catch {return {path,file:undefined};}
      }));
      const fresh=Object.fromEntries(snapshots.map(({path,file})=>[path,file]));
      update(scope,state=>{
        const files={...state.files};
        for(const {path,file} of snapshots) {if(file) files[path]=file;else delete files[path];}
        return {...state,files};
      });
      if(batch.some(comment=>isStale(comment,fresh[comment.path]))) throw new Error("Files changed or became unavailable. Remove outdated comments and select the current lines.");
      if(!hostRef.current.connected || hostRef.current.sessions.find(session=>session.sessionId===scope.sessionId)?.status!=="idle") throw new Error("The session is not ready. Comments retained.");
      await hostRef.current.request(client=>sendReview(client,scope.sessionId,formatReview(batch)));
      const ids=new Set(batch.map(comment=>comment.id));
      update(scope,state=>({...state,comments:state.comments.filter(comment=>!ids.has(comment.id)),sending:false}));
    } catch(error) {
      update(scope,state=>({...state,sending:false,error:error instanceof Error ? error.message : String(error)}));
    }
  },[read,update]);
  const project=host.projectPath ?? "";
  return {host,states,load,scan,select,keepTab,closeTab,navigate,toggle,change,begin,send,readSelection,registerSelectionReader,readTreeScroll,saveTreeScroll,organization:organizations[project] ?? "folders" as FileOrganization,
    setOrganization:(value:FileOrganization)=>setOrganizations(current=>({...current,[project]:value})),
  };
}
const Context=createContext<ReturnType<typeof useViewerStore>|null>(null);
export function FileViewerProvider({host,children}:PluginUIProviderProps<ReactNode>) {
  const value=useViewerStore(host);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useFileViewer() {
  const value=useContext(Context);
  if(!value) throw new Error("Missing file-viewer provider");
  return value;
}
export function useDraftPresence(sessionId:string) {
  const {states}=useFileViewer();
  return Object.entries(states).some(([key,state])=>JSON.parse(key)[0]===sessionId && (!!state.comments.length || !!state.editor || state.sending));
}
export function makeScope(sessionId:string|null,projectPath:string|undefined):Scope|null {
  return sessionId && projectPath ? {key:reviewScope(sessionId,projectPath),sessionId,projectPath} : null;
}
