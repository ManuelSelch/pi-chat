import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActionIcon, UnstyledButton } from "@mantine/core";
import { IconListTree } from "@tabler/icons-react";

interface Props {
  navigation(close:()=>void):ReactNode;
  children(toggle:ReactNode):ReactNode;
  variant?:"files"|"changes";
}

/** Container width, rather than viewport width, governs explorer visibility. */
export function FileBrowserLayout({navigation,children,variant="files"}:Props) {
  const [open,setOpen]=useState(false);
  const toggleRef=useRef<HTMLButtonElement>(null);
  const navigationRef=useRef<HTMLDivElement>(null);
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
  const gripClass=changes ? "@max-[760px]/file-browser:pb-0" : "@max-[620px]/file-browser:pb-0";
  const navigationClass=changes
    ? "w-[390px] min-w-[280px] max-w-[45%] @max-[1100px]/file-browser:w-[310px] @max-[760px]/file-browser:absolute @max-[760px]/file-browser:inset-y-0 @max-[760px]/file-browser:left-0 @max-[760px]/file-browser:w-[350px] @max-[760px]/file-browser:min-w-0 @max-[760px]/file-browser:max-w-[94%] @max-[760px]/file-browser:resize-none @max-[760px]/file-browser:shadow-xl "+(!open ? "@max-[760px]/file-browser:hidden" : "")
    : "w-[160px] min-w-[135px] max-w-[40%] min-[1400px]:w-[180px] @max-[620px]/file-browser:absolute @max-[620px]/file-browser:inset-y-0 @max-[620px]/file-browser:left-0 @max-[620px]/file-browser:w-[210px] @max-[620px]/file-browser:max-w-[80%] @max-[620px]/file-browser:resize-none @max-[620px]/file-browser:shadow-xl "+(!open ? "@max-[620px]/file-browser:hidden" : "");
  const toggle=<ActionIcon ref={toggleRef} variant={open ? "light" : "subtle"} color="gray"
    aria-label="Toggle file tree" aria-expanded={open} onClick={()=>open ? close() : setOpen(true)}
    className={"hidden shrink-0 "+toggleClass}><IconListTree size={17}/></ActionIcon>;
  return <div role="group" aria-label="File browser" className="@container/file-browser relative flex min-h-0 min-w-0 flex-1"
    onKeyDown={event=>{if(event.key!=="Escape" || !open) return;event.stopPropagation();close();}}>
    {open && <UnstyledButton aria-label="Close file tree" onClick={close}
      className={"absolute inset-0 z-20 hidden bg-black/35! "+backdropClass}/>}
    {/* Keep positioned file rows out of the browser's bottom-corner resize grip. */}
    <div ref={navigationRef}
      className={"z-30 flex min-h-0 shrink-0 resize-x flex-col overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden border-r border-(--mantine-color-default-border) bg-(--pi-sidebar-bg) pb-[16px] "+gripClass+" "+navigationClass}>
      {navigation(close)}
    </div>
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children(toggle)}</div>
  </div>;
}
