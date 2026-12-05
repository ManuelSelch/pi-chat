import { useState } from "react";
import { SegmentedControl, UnstyledButton } from "@mantine/core";
import { IconBook, IconChevronDown, IconChevronRight, IconCode, IconFolder, IconLayoutList, IconSettings, IconTestPipe } from "@tabler/icons-react";
import { fileKind, type FileKind } from "./file-kind";

export type TreeMode = "folders" | "categories";
interface Props {
  paths:string[]; selected:string; mode:TreeMode;
  onModeChange(mode:TreeMode):void; onSelect(path:string):void;
}
const kinds:FileKind[]=["Source","Tests","Docs","Config"];
const icons={Source:IconCode,Tests:IconTestPipe,Docs:IconBook,Config:IconSettings};

function KindIcon({kind}:{kind:FileKind}) {
  const Icon=icons[kind];
  return <Icon size={14} className={"kind-icon kind-"+kind.toLowerCase()}/>;
}

export function FileTree({paths,selected,mode,onModeChange,onSelect}:Props) {
  const [collapsed,setCollapsed]=useState<Set<string>>(new Set(["group:Tests","group:Docs"]));
  const visiblePaths=paths.filter(path=>!path.split("/").some(part=>part.startsWith(".")) && !path.startsWith("dist/"));
  function toggle(key:string) {
    setCollapsed(current=>{const next=new Set(current);if(next.has(key)) next.delete(key);else next.add(key);return next;});
  }
  function entries(groupPaths:string[],scope:string,prefix="",depth=0,kind?:FileKind) {
    const names=[...new Set(groupPaths.filter(path=>path.startsWith(prefix)).map(path=>path.slice(prefix.length).split("/")[0]))];
    const isFolder=(name:string)=>groupPaths.some(path=>path.startsWith(prefix+name+"/"));
    names.sort((a,b)=>Number(isFolder(b))-Number(isFolder(a)) || a.localeCompare(b));
    return names.map(name=>{
      const path=prefix+name;
      const folder=isFolder(name);
      const key=scope+":"+path;
      const expanded=!collapsed.has(key);
      return <li key={path}>
        <UnstyledButton className="tree-row" fz={12} style={{paddingLeft:8+depth*10}}
          aria-label={path} aria-expanded={folder ? expanded : undefined}
          aria-current={!folder && selected===path ? "page" : undefined}
          onClick={()=>folder ? toggle(key) : onSelect(path)}>
          {folder ? expanded ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/> : <span className="tree-spacer"/>}
          <KindIcon kind={kind ?? fileKind(path)}/><span className="tree-name">{name}</span>
        </UnstyledButton>
        {folder && expanded && <ul>{entries(groupPaths,scope,path+"/",depth+1,kind)}</ul>}
      </li>;
    });
  }
  return <nav className="file-tree" aria-label="Project files" tabIndex={0}>
    <div className="tree-mode"><SegmentedControl fullWidth size="xs" aria-label="File organization" value={mode}
      onChange={value=>onModeChange(value as TreeMode)} data={[{label:<span className="tree-mode-icon" aria-label="Folders"><IconFolder size={16}/></span>,value:"folders"},{label:<span className="tree-mode-icon" aria-label="Categories"><IconLayoutList size={16}/></span>,value:"categories"}]}
      styles={{label:{fontSize:11,padding:"5px 6px"}}}/></div>
    <div className="tree-entries">
      {mode==="folders" ? <ul>{entries(visiblePaths,"folders")}</ul> : kinds.map(kind=>{
        const matching=visiblePaths.filter(path=>fileKind(path)===kind);
        if(!matching.length) return null;
        const expanded=!collapsed.has("group:"+kind);
        return <section className="kind-group" key={kind} aria-label={kind+" files"}>
          <UnstyledButton className="kind-heading" fz={11} aria-label={kind} aria-expanded={expanded} onClick={()=>toggle("group:"+kind)}>
            {expanded ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/>}
            <KindIcon kind={kind}/><span>{kind}</span><span className="kind-count">{matching.length}</span>
          </UnstyledButton>
          {expanded && <ul>{entries(matching,kind,"",0,kind)}</ul>}
        </section>;
      })}
    </div>
  </nav>;
}
