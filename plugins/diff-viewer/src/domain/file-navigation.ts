import type { ChangedFile } from "../contract.js";
import { groupFiles as sharedGroups, type NavigationNode as SharedNode } from "@manuelselch/pi-code-review/file-tree";
export { fileKind, type FileKind } from "@manuelselch/pi-code-review/file-kind";
export { navigationFiles } from "@manuelselch/pi-code-review/file-tree";
export type FileNode = {type:"file";path:string;name:string;file:ChangedFile};
export type FolderNode = {type:"folder";path:string;name:string;children:NavigationNode[];count:number;added:number;removed:number};
export type NavigationNode = FileNode|FolderNode;
export interface FileGroup {kind:import("@manuelselch/pi-code-review/file-kind").FileKind;files:ChangedFile[];nodes:NavigationNode[];added:number;removed:number}

export function changeTotals(files:readonly Pick<ChangedFile,"added"|"removed">[]) {
  return files.reduce((total,file)=>({added:total.added+file.added,removed:total.removed+file.removed}),{added:0,removed:0});
}
function withTotals(node:SharedNode<ChangedFile>):NavigationNode {
  if(node.type==="file") return node;
  const children=node.children.map(withTotals);
  const totals=changeTotals(children.map(child=>child.type==="file" ? child.file : child));
  return {...node,children,...totals};
}
export function groupFiles(files:ChangedFile[]):FileGroup[] {
  return sharedGroups(files).map(group=>({...group,nodes:group.nodes.map(withTotals),...changeTotals(group.files)}));
}
