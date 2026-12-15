import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ActionIcon, Portal, UnstyledButton } from "@mantine/core";
import { IconListTree } from "@tabler/icons-react";
import { FileTreeSeparator } from "./FileTreeSeparator.js";

interface Props {
  navigation(close:()=>void):ReactNode;
  children(treeVisible:boolean):ReactNode;
  treeToolbar?:HTMLElement|null;
  variant?:"files"|"changes";
}

/** Container width, rather than viewport width, governs explorer visibility. */
export function FileBrowserLayout({navigation,children,treeToolbar,variant="files"}:Props) {
  const [overlayOpen,setOverlayOpen]=useState(false);
  const [wideOpen,setWideOpen]=useState(true);
  const [preferredWidth,setPreferredWidth]=useState<number>();
  const [measured,setMeasured]=useState({browser:0,navigation:0});
  const navigationId=useId();
  const browserRef=useRef<HTMLDivElement>(null);
  const toggleRef=useRef<HTMLButtonElement>(null);
  const navigationRef=useRef<HTMLDivElement>(null);
  const changes=variant==="changes";
  const overlay=measured.browser<(changes ? 760 : 620);
  const overlayVisible=overlay && overlayOpen;
  const treeVisible=overlay ? overlayOpen : wideOpen;
  useLayoutEffect(()=>{
    const browser=browserRef.current;
    const navigation=navigationRef.current;
    if(!browser || !navigation) return;
    function measure(browser:HTMLElement,navigation:HTMLElement) {
      const browserWidth=browser.getBoundingClientRect().width;
      const navigationWidth=navigation.offsetWidth;
      setMeasured(current=>current.browser===browserWidth && current.navigation===navigationWidth ? current : {browser:browserWidth,navigation:navigationWidth});
    }
    measure(browser,navigation);
    if(typeof ResizeObserver==="undefined") return;
    const observer=new ResizeObserver(()=>measure(browser,navigation));
    observer.observe(browser);
    observer.observe(navigation);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(!overlay) setOverlayOpen(false);
    else if(overlayOpen) navigationRef.current?.querySelector<HTMLElement>("button,input")?.focus();
  },[overlay,overlayOpen]);
  function close() {
    if(!overlayVisible) return;
    setOverlayOpen(false);
    toggleRef.current?.focus();
  }
  function toggleTree() {
    if(!overlay) setWideOpen(current=>!current);
    else if(overlayOpen) close();
    else setOverlayOpen(true);
  }
  const min=changes ? 280 : 135;
  const max=Math.max(min,Math.floor(measured.browser*(changes ? .45 : .4)));
  const width=Math.min(max,Math.max(min,preferredWidth ?? measured.navigation));
  const navigationWidth=preferredWidth===undefined ? undefined : {"--file-tree-width":preferredWidth+"px"} as CSSProperties;
  const navigationClass=changes
    ? "w-[var(--file-tree-width,390px)] min-w-[280px] max-w-[45%] @max-[1100px]/file-browser:w-[var(--file-tree-width,310px)] @max-[760px]/file-browser:absolute @max-[760px]/file-browser:inset-y-0 @max-[760px]/file-browser:left-0 @max-[760px]/file-browser:z-30 @max-[760px]/file-browser:w-[350px] @max-[760px]/file-browser:min-w-0 @max-[760px]/file-browser:max-w-[94%] @max-[760px]/file-browser:shadow-xl "
    : "w-[var(--file-tree-width,160px)] min-w-[135px] max-w-[40%] min-[1400px]:w-[var(--file-tree-width,180px)] @max-[620px]/file-browser:absolute @max-[620px]/file-browser:inset-y-0 @max-[620px]/file-browser:left-0 @max-[620px]/file-browser:z-30 @max-[620px]/file-browser:w-[210px] @max-[620px]/file-browser:max-w-[80%] @max-[620px]/file-browser:shadow-xl ";
  return <div ref={browserRef} role="group" aria-label="File browser" className="@container/file-browser relative flex min-h-0 min-w-0 flex-1 has-[[data-dragging=true]]:select-none"
    onKeyDown={event=>{if(event.key!=="Escape" || !overlayVisible) return;event.stopPropagation();close();}}>
    {treeToolbar && <Portal target={treeToolbar}>
      <ActionIcon ref={toggleRef} size={28} variant="subtle" color="gray"
        aria-label={treeVisible ? "Hide file tree" : "Show file tree"} aria-expanded={treeVisible} aria-controls={navigationId} onClick={toggleTree}
        className="shrink-0 aria-expanded:text-(--mantine-color-anchor)"><IconListTree size={17}/></ActionIcon>
    </Portal>}
    {overlayVisible && <UnstyledButton aria-label="Close file tree" tabIndex={-1} onClick={close}
      className="absolute inset-0 z-20 bg-black/35!"/>}
    <div ref={navigationRef} id={navigationId} style={navigationWidth}
      className={(treeVisible ? "flex " : "hidden ")+"min-h-0 shrink-0 flex-col overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-(--pi-sidebar-bg) "+navigationClass}>
      {navigation(close)}
    </div>
    {!overlay && wideOpen && <FileTreeSeparator controls={navigationId} min={min} max={max} width={width} onResize={setPreferredWidth}/>}
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children(treeVisible)}</div>
  </div>;
}
