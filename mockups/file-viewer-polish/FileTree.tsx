import { useState } from "react";
import { UnstyledButton } from "@mantine/core";
import { IconBook, IconCode, IconTestPipe, IconChevronDown, IconChevronRight, IconFile, IconFolder, IconFolderOpen } from "@tabler/icons-react";

interface Props { paths:string[]; selected:string; onSelect(path:string):void }

export function FileTree({paths,selected,onSelect}:Props) {
  const [collapsed,setCollapsed] = useState<Set<string>>(new Set());
  const visiblePaths=paths.filter(path=>!path.split("/").some(part=>part.startsWith(".")) && !path.startsWith("dist/"));
  function entries(prefix="",depth=0) {
    const names=[...new Set(visiblePaths.filter(path=>path.startsWith(prefix)).map(path=>path.slice(prefix.length).split("/")[0]))];
    const isFolder=(name:string)=>visiblePaths.some(path=>path.startsWith(prefix+name+"/"));
    names.sort((a,b)=>Number(isFolder(b))-Number(isFolder(a)) || a.localeCompare(b));
    return names.map(name=>{
      const path=prefix+name;
      const folder=isFolder(name);
      const expanded=!collapsed.has(path);
      const category=/(^|\/)(__tests__|tests?|testing)(\/|$)|\.(test|spec)\./.test(path) ? "tests" : /(^|\/)docs?(\/|$)|\.(md|mdx)$/.test(path) ? "docs" : /(^|\/)src(\/|$)/.test(path) ? "source" : "other";
      const CategoryIcon=category==="tests" ? IconTestPipe : category==="docs" ? IconBook : category==="source" ? IconCode : null;
      return <li key={path}><UnstyledButton className="tree-row" data-category={category} style={{paddingLeft:8+depth*10}} title={path} aria-label={path} aria-expanded={folder ? expanded : undefined} aria-current={!folder && selected===path ? "page" : undefined} onClick={()=>{
        if(!folder) {onSelect(path);return;}
        setCollapsed(current=>{const next=new Set(current);if(next.has(path)) next.delete(path);else next.add(path);return next;});
      }}>{folder ? <>{expanded ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/>} {CategoryIcon ? <CategoryIcon size={14}/> : expanded ? <IconFolderOpen size={14}/> : <IconFolder size={14}/>}</> : <><span className="tree-spacer"/>{CategoryIcon ? <CategoryIcon size={14}/> : <IconFile size={14}/>}</>}<span className="tree-name">{name}</span></UnstyledButton>{folder && expanded && <ul>{entries(path+"/",depth+1)}</ul>}</li>;
    });
  }
  return <nav className="file-tree" aria-label="Project files"><ul>{entries()}</ul></nav>;
}
