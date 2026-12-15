import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ActionIcon, UnstyledButton } from "@mantine/core";
import { IconListTree } from "@tabler/icons-react";
import { FileTreeSeparator } from "./FileTreeSeparator.js";

interface Props {
  navigation(close:()=>void):ReactNode;
  children(toggle:ReactNode):ReactNode;
  variant?:"files"|"changes";
}

/** Container width, rather than viewport width, governs explorer visibility. */
export function FileBrowserLayout({navigation,children,variant="files"}:Props) {
  const [open,setOpen]=useState(false);
  const [preferredWidth,setPreferredWidth]=useState<number>();
  const [measured,setMeasured]=useState({browser:0,navigation:0});
  const navigationId=useId();
  const browserRef=useRef<HTMLDivElement>(null);
  const toggleRef=useRef<HTMLButtonElement>(null);
  const navigationRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const browser=browserRef.current;
    const navigation=navigationRef.current;
    if(!browser || !navigation || typeof ResizeObserver==="undefined") return;
    const observer=new ResizeObserver(()=>{
      setMeasured({browser:browser.getBoundingClientRect().width,navigation:navigation.offsetWidth});
    });
    observer.observe(browser);
    observer.observe(navigation);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    if(open) navigationRef.current?.querySelector<HTMLElement>("button,input")?.focus();
  },[open]);
  function close() {
    setOpen(false);
    if(open) toggleRef.current?.focus();
  }
  const changes=variant==="changes";
  const toggleClass=changes ? "@max-[760px]/file-browser:inline-flex" : "@max-[620px]/file-browser:inline-flex";
  const backdropClass=changes ? "@max-[760px]/file-browser:block" : "@max-[620px]/file-browser:block";
  const separatorClass=changes ? "@max-[760px]/file-browser:hidden" : "@max-[620px]/file-browser:hidden";
  const min=changes ? 280 : 135;
  const max=Math.max(min,Math.floor(measured.browser*(changes ? .45 : .4)));
  const width=Math.min(max,Math.max(min,preferredWidth ?? measured.navigation));
  const navigationWidth=preferredWidth===undefined ? undefined : {"--file-tree-width":preferredWidth+"px"} as CSSProperties;
  const navigationClass=changes
    ? "w-[var(--file-tree-width,390px)] min-w-[280px] max-w-[45%] @max-[1100px]/file-browser:w-[var(--file-tree-width,310px)] @max-[760px]/file-browser:absolute @max-[760px]/file-browser:inset-y-0 @max-[760px]/file-browser:left-0 @max-[760px]/file-browser:z-30 @max-[760px]/file-browser:w-[350px] @max-[760px]/file-browser:min-w-0 @max-[760px]/file-browser:max-w-[94%] @max-[760px]/file-browser:shadow-xl "
    : "w-[var(--file-tree-width,160px)] min-w-[135px] max-w-[40%] min-[1400px]:w-[var(--file-tree-width,180px)] @max-[620px]/file-browser:absolute @max-[620px]/file-browser:inset-y-0 @max-[620px]/file-browser:left-0 @max-[620px]/file-browser:z-30 @max-[620px]/file-browser:w-[210px] @max-[620px]/file-browser:max-w-[80%] @max-[620px]/file-browser:shadow-xl ";
  const toggle=<ActionIcon ref={toggleRef} variant={open ? "light" : "subtle"} color="gray"
    aria-label="Toggle file tree" aria-expanded={open} aria-controls={navigationId} onClick={()=>open ? close() : setOpen(true)}
    className={"hidden shrink-0 "+toggleClass}><IconListTree size={17}/></ActionIcon>;
  return <div ref={browserRef} role="group" aria-label="File browser" className="@container/file-browser relative flex min-h-0 min-w-0 flex-1 has-[[data-dragging=true]]:select-none"
    onKeyDown={event=>{if(event.key!=="Escape" || !open) return;event.stopPropagation();close();}}>
    {open && <UnstyledButton aria-label="Close file tree" onClick={close}
      className={"absolute inset-0 z-20 hidden bg-black/35! "+backdropClass}/>}
    <div ref={navigationRef} id={navigationId} style={navigationWidth}
      className={"flex min-h-0 shrink-0 flex-col overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-(--pi-sidebar-bg) "+navigationClass+(!open ? separatorClass : "")}>
      {navigation(close)}
    </div>
    <FileTreeSeparator controls={navigationId} min={min} max={max} width={width} className={separatorClass} onResize={setPreferredWidth}/>
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children(toggle)}</div>
  </div>;
}
