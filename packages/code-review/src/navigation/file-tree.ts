import { fileKind, type FileKind } from "./file-kind.js";
export interface TreeFile {path:string}
export type FileNode<T extends TreeFile> = { type:"file"; path:string; name:string; file:T };
export type FolderNode<T extends TreeFile> = { type:"folder"; path:string; name:string; children:NavigationNode<T>[]; count:number };
export type NavigationNode<T extends TreeFile> = FileNode<T> | FolderNode<T>;
export interface FileGroup<T extends TreeFile> { kind:FileKind; files:T[]; nodes:NavigationNode<T>[] }
const kinds:FileKind[] = ["Source","Tests","Mockups","Docs","Config"];

export function buildFileTree<T extends TreeFile>(files:readonly T[]):NavigationNode<T>[] {
  const root:FolderNode<T> = {type:"folder",path:"",name:"",children:[],count:files.length};
  for (const file of files) {
    let parent = root;
    const parts = file.path.split("/");
    parts.slice(0,-1).forEach((name,index)=>{
      const path = parts.slice(0,index+1).join("/");
      let folder = parent.children.find((node):node is FolderNode<T>=>node.type==="folder" && node.path===path);
      if (!folder) { folder={type:"folder",name,path,children:[],count:0}; parent.children.push(folder); }
      folder.count++;
      parent=folder;
    });
    parent.children.push({type:"file",name:parts.at(-1)!,path:file.path,file});
  }
  function compact(nodes:NavigationNode<T>[]):NavigationNode<T>[] {
    return nodes.map(node=>{
      if (node.type==="file") return node;
      let folder = node;
      while (folder.children.length===1 && folder.children[0]!.type==="folder") {
        const child = folder.children[0] as FolderNode<T>;
        folder = {...child,name:folder.name+"/"+child.name};
      }
      return {...folder,children:compact(folder.children)};
    }).sort((a,b)=>Number(a.type==="file")-Number(b.type==="file")||a.name.localeCompare(b.name));
  }
  return compact(root.children);
}

export function navigationFiles<T extends TreeFile>(nodes:NavigationNode<T>[]):T[] {
  return nodes.flatMap(node=>node.type==="file" ? [node.file] : navigationFiles(node.children));
}

export function groupFiles<T extends TreeFile>(files:readonly T[]):FileGroup<T>[] {
  return kinds.flatMap(kind=>{
    const matching = files.filter(file=>fileKind(file.path)===kind);
    if (!matching.length) return [];
    const nodes = buildFileTree(matching);
    return [{kind,nodes,files:navigationFiles(nodes)}];
  });
}
