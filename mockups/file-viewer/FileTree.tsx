import { useState } from "react";
import { UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight, IconFile, IconFolder, IconFolderOpen } from "@tabler/icons-react";

interface Props { paths:string[]; selected:string; onSelect(path:string):void }

export function FileTree({paths,selected,onSelect}:Props) {
  const [collapsed,setCollapsed] = useState<Set<string>>(new Set());
  function entries(prefix="",depth=0) {
    const names=[...new Set(paths.filter(path=>path.startsWith(prefix)).map(path=>path.slice(prefix.length).split("/")[0]))];
    const isFolder=(name:string)=>paths.some(path=>path.startsWith(prefix+name+"/"));
    names.sort((a,b)=>Number(isFolder(b))-Number(isFolder(a)) || a.localeCompare(b));
    return names.map(name=>{
      const path=prefix+name;
      const folder=isFolder(name);
      const expanded=!collapsed.has(path);
      return <li key={path}><UnstyledButton className="tree-row" style={{paddingLeft:10+depth*14}} aria-label={path} aria-expanded={folder ? expanded : undefined} aria-current={!folder && selected===path ? "page" : undefined} onClick={()=>{
        if(!folder) {onSelect(path);return;}
        setCollapsed(current=>{const next=new Set(current);if(next.has(path)) next.delete(path);else next.add(path);return next;});
      }}>{folder ? <>{expanded ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/>} {expanded ? <IconFolderOpen size={15}/> : <IconFolder size={15}/>}</> : <><span className="tree-spacer"/><IconFile size={15}/></>}<span className="tree-name">{name}</span></UnstyledButton>{folder && expanded && <ul>{entries(path+"/",depth+1)}</ul>}</li>;
    });
  }
  return <nav className="file-tree" aria-label="Project files"><ul>{entries()}</ul></nav>;
}
