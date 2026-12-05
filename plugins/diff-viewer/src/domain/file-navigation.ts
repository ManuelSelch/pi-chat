import type { ChangedFile } from "../contract.js";
import type { FileNode as SharedFileNode, FolderNode as SharedFolderNode, NavigationNode as SharedNode, FileGroup as SharedGroup } from "@manuelselch/pi-code-review/file-tree";
export { fileKind, type FileKind } from "@manuelselch/pi-code-review/file-kind";
export { groupFiles, navigationFiles } from "@manuelselch/pi-code-review/file-tree";
export type FileNode=SharedFileNode<ChangedFile>;
export type FolderNode=SharedFolderNode<ChangedFile>;
export type NavigationNode=SharedNode<ChangedFile>;
export type FileGroup=SharedGroup<ChangedFile>;
