import type { ReactNode } from "react";
import { Tooltip, UnstyledButton } from "@mantine/core";
import { IconBook, IconChevronDown, IconChevronRight, IconCode, IconSettings, IconTestPipe } from "@tabler/icons-react";
import type { FileKind } from "./file-kind.js";

const icons={Source:IconCode,Tests:IconTestPipe,Docs:IconBook,Config:IconSettings};
const colors={Source:"text-(--mantine-color-blue-4)",Tests:"text-(--mantine-color-violet-4)",Docs:"text-(--mantine-color-yellow-5)",Config:"text-(--mantine-color-dimmed)"};

export function FileKindIcon({kind,size=14}:{kind:FileKind;size?:number}) {
  const Icon=icons[kind];
  return <Icon size={size} className={"shrink-0 "+colors[kind]}/>;
}

interface Props {
  path:string; name:string; icon:ReactNode; onClick():void;
  expanded?:boolean; selected?:boolean; depth?:number; label?:string;
  trailing?:ReactNode; fullPathTooltip?:boolean;
}
export function FileTreeRow({path,name,icon,onClick,expanded,selected,depth=0,label,trailing,fullPathTooltip=false}:Props) {
  const row=<UnstyledButton aria-label={label ?? path} aria-expanded={expanded}
    aria-current={selected ? "page" : undefined} aria-pressed={expanded===undefined ? selected : undefined}
    onClick={onClick} fz={12} lh={1.35} pr={8} style={{paddingLeft:8+depth*10}}
    className="relative flex min-h-[25px] w-full items-center gap-1 pr-2 text-[12px] leading-[1.35] text-(--mantine-color-text) hover:bg-(--mantine-color-default-hover)! aria-[current=page]:bg-(--mantine-color-blue-light)! aria-[current=page]:font-semibold aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-0 aria-[current=page]:before:left-0 aria-[current=page]:before:w-[3px] aria-[current=page]:before:bg-(--mantine-color-blue-4)">
    {expanded===undefined ? <span className="w-3 shrink-0"/> : expanded ? <IconChevronDown size={12} className="shrink-0"/> : <IconChevronRight size={12} className="shrink-0"/>}
    {icon}<span className="min-w-0 flex-1 truncate text-left">{name}</span>{trailing}
  </UnstyledButton>;
  return fullPathTooltip ? <Tooltip label={path} openDelay={500} withArrow>{row}</Tooltip> : row;
}
