import type { ReactNode } from "react";
import { UnstyledButton } from "@mantine/core";
import { IconBook, IconBrowser, IconChevronDown, IconChevronRight, IconCode, IconFolder, IconFolderOpen, IconSettings, IconTestPipe } from "@tabler/icons-react";
import type { FileKind } from "./file-kind.js";

const icons={Source:IconCode,Tests:IconTestPipe,Mockups:IconBrowser,Docs:IconBook,Config:IconSettings};
const colors={Source:"text-(--mantine-color-blue-4)",Tests:"text-(--mantine-color-violet-4)",Mockups:"text-(--mantine-color-teal-4)",Docs:"text-(--mantine-color-yellow-5)",Config:"text-(--mantine-color-dimmed)"};

export function FileKindIcon({kind,size=14,muted=false}:{kind:FileKind;size?:number;muted?:boolean}) {
  const Icon=icons[kind];
  return <Icon size={size} stroke={muted ? 1.6 : undefined} aria-hidden className={"shrink-0 "+colors[kind]+(muted ? " opacity-75" : "")}/>;
}

interface Props {
  path:string; name:string; icon?:ReactNode; onClick():void;
  expanded?:boolean; selected?:boolean; depth?:number; label?:string;
  trailing?:ReactNode; description?:string;
}
export function FileTreeRow({path,name,icon,onClick,expanded,selected,depth=0,label,trailing,description}:Props) {
  const FolderIcon=expanded ? IconFolderOpen : IconFolder;
  const Chevron=expanded ? IconChevronDown : IconChevronRight;
  return <UnstyledButton aria-label={label ?? path} aria-description={description} aria-expanded={expanded}
    aria-current={selected ? "page" : undefined} aria-pressed={expanded===undefined ? selected : undefined}
    onClick={onClick} fz={12} lh={1.35} px={6} style={depth ? {paddingLeft:6+depth*12} : undefined}
    className="flex min-h-[27px] w-full min-w-0 items-center gap-[5px] rounded-sm text-(--mantine-color-text) hover:bg-(--mantine-color-default-hover)! aria-[current=page]:bg-[var(--pi-selected-bg,var(--mantine-color-blue-light))]! aria-[current=page]:shadow-[inset_2px_0_var(--mantine-color-blue-4)]">
    {expanded===undefined ? <><span className="w-[11px] shrink-0"/>{icon}</> : <>
      <Chevron size={11} className="shrink-0 text-(--mantine-color-dimmed)" aria-hidden/>
      <FolderIcon size={15} stroke={1.65} className="shrink-0 text-(--mantine-color-dimmed)" aria-hidden/>
    </>}
    <span className={"min-w-0 flex-1 truncate text-left "+(expanded===undefined ? "" : "font-medium")}>{name}</span>{trailing}
  </UnstyledButton>;
}
