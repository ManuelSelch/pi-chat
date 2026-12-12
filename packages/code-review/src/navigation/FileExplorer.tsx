import { useMemo, useState, type ReactNode } from "react";
import { Text, UnstyledButton } from "@mantine/core";
import { IconChevronDown, IconChevronRight } from "@tabler/icons-react";
import { fileKind, type FileKind } from "./file-kind.js";
import { buildFileTree, groupFiles, navigationFiles, type TreeFile, type NavigationNode } from "./file-tree.js";
import { FileTreeRow, FileKindIcon } from "./FileTreeRow.js";
import type { FileOrganization } from "./FileOrganizationControl.js";

interface Props {
  files:readonly TreeFile[]; organization:FileOrganization; label:string; selected:string|null;
  initiallyCollapsedKinds?:readonly FileKind[];
  onSelect(path:string):void; renderSuffix?(path:string):ReactNode; renderTotals?(files:readonly TreeFile[]):ReactNode;
}
/** Complete, already-discovered file sets; no filesystem or feature state ownership. */
export function FileExplorer({files,organization,label,selected,onSelect,renderSuffix,renderTotals,initiallyCollapsedKinds=["Tests","Docs"]}:Props) {
  const [expansion,setExpansion]=useState<Record<string,boolean>>({});
  const groups=useMemo(()=>groupFiles(files),[files]);
  const folders=useMemo(()=>buildFileTree(files),[files]);
  function expanded(key:string,initial=true) {return expansion[key] ?? initial;}
  function toggle(key:string,initial=true) {setExpansion(current=>({...current,[key]:!(current[key] ?? initial)}));}
  function row(node:NavigationNode<TreeFile>,scope:string,kind?:FileKind):ReactNode {
    if(node.type==="file") return <FileTreeRow key={node.path} path={node.path} name={node.name}
      selected={node.path===selected} icon={<FileKindIcon kind={kind ?? fileKind(node.path)}/>}
      trailing={renderSuffix?.(node.path)} onClick={()=>onSelect(node.path)}/>;
    const key=scope+":"+node.path;
    return <div key={node.path}><FileTreeRow path={node.path} name={node.name} label={"Folder "+node.path}
      expanded={expanded(key)} icon={<FileKindIcon kind={kind ?? fileKind(node.path)}/>}
      trailing={renderTotals ? renderTotals(navigationFiles(node.children)) : <span className="text-[10px] text-(--mantine-color-dimmed)">{node.count}</span>}
      onClick={()=>toggle(key)}/>
      {expanded(key) && <div className="pl-2.5">{node.children.map(child=>row(child,scope,kind))}</div>}
    </div>;
  }
  return <nav tabIndex={-1} aria-label={label} className="min-h-0 flex-1 overflow-auto px-1.5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    {organization==="folders" ? folders.map(node=>row(node,"folders")) : groups.map(group=>{
      const key="category:"+group.kind;
      const initial=!initiallyCollapsedKinds.includes(group.kind);
      const open=expanded(key,initial);
      return <section key={group.kind} className="pb-2">
        <UnstyledButton fz={11} px={8} py={4} aria-label={group.kind} aria-expanded={open}
          onClick={()=>toggle(key,initial)} className="mt-2 mb-px flex min-h-7 w-full items-center gap-1 rounded-xs hover:bg-(--mantine-color-default-hover)!">
          {open ? <IconChevronDown size={12}/> : <IconChevronRight size={12}/>}
          <FileKindIcon kind={group.kind}/><strong className="flex-1 text-left text-[11px] font-semibold">{group.kind}</strong>
          <span className="text-[10px] text-(--mantine-color-dimmed)">{group.files.length}</span>{renderTotals?.(group.files)}
        </UnstyledButton>
        {open && group.nodes.map(node=>row(node,"categories:"+group.kind,group.kind))}
      </section>;
    })}
    {!files.length && <Text size="xs" c="dimmed" className="p-3">No matching files</Text>}
  </nav>;
}
