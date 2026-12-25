import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ActionIcon, UnstyledButton } from "@mantine/core";
import { IconFolder } from "@tabler/icons-react";
import { FileTreeSeparator } from "./FileTreeSeparator.js";

// Both plugins use the same mounted web library. The dock preference lasts for this app window.
let dock={open:true,width:210};
const listeners=new Set<()=>void>();
function subscribe(listener:()=>void) {
  listeners.add(listener);
  return ()=>{listeners.delete(listener);};
}
const readDock=()=>dock;
function updateDock(patch:Partial<typeof dock>) {
  dock={...dock,...patch};
  for(const listener of listeners) listener();
}

interface Props {
  active?:boolean;
  filter?:ReactNode;
  navigation(close:()=>void,visible:boolean):ReactNode;
  children(treeVisible:boolean,focusToggle:()=>void):ReactNode;
}

export function FileBrowserLayout({active=true,filter,navigation,children}:Props) {
  const {open,width:preferredWidth}=useSyncExternalStore(subscribe,readDock,readDock);
  const [overlayOpen,setOverlayOpen]=useState(false);
  const [browserWidth,setBrowserWidth]=useState(0);
  const navigationId=useId();
  const browserRef=useRef<HTMLDivElement>(null);
  const toggleRef=useRef<HTMLButtonElement>(null);
  const navigationRef=useRef<HTMLDivElement>(null);
  const overlay=browserWidth<760;
  const overlayVisible=active && overlay && overlayOpen;
  const treeVisible=active && (overlay ? overlayOpen : open);
  useLayoutEffect(()=>{
    const browser=browserRef.current;
    if(!browser) return;
    function measure(node:HTMLElement) {
      const width=node.getBoundingClientRect().width;
      if(width>0) setBrowserWidth(width);
    }
    measure(browser);
    if(typeof ResizeObserver==="undefined") return;
    const observer=new ResizeObserver(()=>measure(browser));
    observer.observe(browser);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(!active || !overlay) setOverlayOpen(false);
    else if(overlayOpen) navigationRef.current?.querySelector<HTMLElement>("input:not(:disabled),button:not(:disabled)")?.focus();
  },[active,overlay,overlayOpen]);
  function focusToggle() {toggleRef.current?.focus();}
  function close() {
    if(!overlayVisible) return;
    setOverlayOpen(false);
    focusToggle();
  }
  function toggle() {
    if(!overlay) updateDock({open:!open});
    else if(overlayOpen) close();
    else setOverlayOpen(true);
  }
  const min=175;
  const max=Math.max(min,Math.floor(browserWidth*.4));
  const width=Math.min(max,Math.max(min,preferredWidth));
  const rail=treeVisible ? "absolute top-0 left-0 z-40 w-8" : "w-8 shrink-0 bg-(--pi-sidebar-bg) shadow-[inset_-1px_0_var(--mantine-color-default-border)]";
  const navigationClass=overlay ? "absolute inset-y-0 left-0 z-30 w-[210px] max-w-[84%] border-r border-(--mantine-color-default-border) shadow-xl" : "relative";
  return <div ref={browserRef} role="group" aria-label="File browser" className="@container/file-browser relative flex min-h-0 min-w-0 flex-1 has-[[data-dragging=true]]:select-none"
    onKeyDown={event=>{if(event.key!=="Escape" || !overlayVisible) return;event.stopPropagation();close();}}>
    <div data-file-rail className={"flex justify-center pt-2 "+rail}>
      <ActionIcon ref={toggleRef} size={28} variant={treeVisible ? "light" : "subtle"} color={treeVisible ? "blue" : "gray"}
        aria-label={treeVisible ? "Hide file tree" : "Show file tree"} aria-expanded={treeVisible} aria-controls={navigationId} onClick={toggle}>
        <IconFolder size={17} aria-hidden/>
      </ActionIcon>
    </div>
    {overlayVisible && <UnstyledButton aria-label="Close file tree" tabIndex={-1} onClick={close} className="absolute inset-0 z-20 bg-black/35!"/>}
    <div ref={navigationRef} id={navigationId} hidden={!treeVisible} style={overlay ? undefined : {width}}
      className={"flex min-h-0 shrink-0 flex-col overflow-hidden bg-(--pi-sidebar-bg) [&[hidden]]:!hidden "+navigationClass}>
      <div className="shrink-0 py-2 pr-2 pl-9">{filter ?? <div className="h-7"/>}</div>
      {navigation(close,treeVisible)}
    </div>
    {!overlay && treeVisible && <FileTreeSeparator controls={navigationId} min={min} max={max} width={width} onResize={value=>updateDock({width:value})}/>}
    <div className={"flex min-h-0 min-w-0 flex-1 flex-col"+(overlayVisible ? " ml-8" : "")}>
      {children(treeVisible,focusToggle)}
    </div>
  </div>;
}
