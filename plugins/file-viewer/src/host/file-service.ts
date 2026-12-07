import { constants } from "node:fs";
import { opendir, open, realpath, stat } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { createHash } from "node:crypto";
import { ignoredEntries } from "./ignored-entries.js";
import type { FileEntry, FileSnapshot, FileErrorCode } from "../contract.js";

const MAX_BYTES=1024*1024;
const MAX_ENTRIES=1000;
const hiddenDirectories=new Set([".git","node_modules"]);
export class FileReadError extends Error {
  constructor(readonly code:FileErrorCode,message:string) {super(message);}
}
function safeError(error:unknown):FileReadError {
  if(error instanceof FileReadError) return error;
  const code=(error as NodeJS.ErrnoException)?.code;
  if(code==="ENOENT" || code==="ENOTDIR") return new FileReadError("notFound","File or folder no longer exists. Refresh and choose another file.");
  if(code==="EACCES" || code==="EPERM") return new FileReadError("permissionDenied","The server cannot read this file or folder.");
  return new FileReadError("readFailed","Unable to read this file or folder. Refresh and try again.");
}
async function target(projectPath:string,path:string) {
  if(!isAbsolute(projectPath) || isAbsolute(path) || path.includes("\\") || path.split("/").includes("..") || /[\u0000-\u001f\u007f]/.test(path))
    throw new FileReadError("invalidPath","Choose a project-relative path.");
  const root=await realpath(projectPath);
  const full=await realpath(resolve(root,path));
  const local=relative(root,full);
  if(local===".." || local.startsWith(".."+sep) || isAbsolute(local))
    throw new FileReadError("outsideProject","This file is outside the session project.");
  return {full,path:local.split(sep).join("/")};
}

function assertContained(root:string,full:string) {
  const local=relative(root,full);
  if(local===".." || local.startsWith(".."+sep) || isAbsolute(local))
    throw new FileReadError("outsideProject","This file is outside the session project.");
  return local.split(sep).join("/");
}
async function readTarget(projectPath:string,path:string) {
  if(!isAbsolute(projectPath) || path.includes("\\") || /[\u0000-\u001f\u007f]/.test(path))
    throw new FileReadError("invalidPath","Choose a filesystem path within the session project.");
  const lexicalRoot=resolve(projectPath);
  const lexicalFull=resolve(lexicalRoot,path);
  assertContained(lexicalRoot,lexicalFull);
  const root=await realpath(lexicalRoot);
  const full=await realpath(lexicalFull);
  return {full,path:assertContained(root,full)};
}
const mediaExtensions=new Set([".pdf",".svg",".svgz",".png",".apng",".jpg",".jpeg",".jfif",".gif",".webp",".bmp",".ico",".cur",".tif",".tiff",".avif",".heic",".heif",".jxl",".jp2",".pbm",".pgm",".ppm",".pnm",".pam",".xbm",".xpm",".eps"]);
function isMedia(path:string,content:string):boolean {
  if(mediaExtensions.has(extname(path).toLowerCase())) return true;
  // ASCII-based formats can pass both the NUL and fatal UTF-8 checks.
  if(/^\s*(?:%PDF-|GIF8[79]a|P[1-7]\s|\/\* XPM \*\/)/.test(content)) return true;
  return /^\s*(?:(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE\s+svg[\s\S]*?>)\s*)*<svg(?:\s|\/?>)/i.test(content);
}

/** Bounded reads from the captured session project; Git is only used to filter listings. */
export class FileService {
  async scan(projectPath:string):Promise<FileEntry[]> {
    const pending=[""];
    const files:FileEntry[]=[];
    const deadline=Date.now()+15000;
    let directories=0;
    try {
      while(pending.length) {
        if(++directories>1000 || Date.now()>deadline)
          throw new FileReadError("tooLarge","Category scan exceeds 1,000 folders or 15 seconds. Use Folders to browse this project.");
        const entries=await this.list(projectPath,pending.pop()!);
        if(Date.now()>deadline) throw new FileReadError("tooLarge","Category scan exceeded 15 seconds. Use Folders to browse this project.");
        for(const entry of entries) {
          if(entry.kind==="directory") pending.push(entry.path);
          else files.push(entry);
          if(files.length>10000 || pending.length+directories>1000)
            throw new FileReadError("tooLarge","Category scan exceeds 10,000 files or 1,000 folders. Use Folders to browse this project.");
        }
      }
      return files.sort((a,b)=>a.path.localeCompare(b.path));
    } catch(error) {throw safeError(error);}
  }
  async list(projectPath:string,path:string):Promise<FileEntry[]> {
    try {
      const directory=await target(projectPath,path);
      if(!(await stat(directory.full)).isDirectory()) throw new FileReadError("notDirectory","Choose a folder to browse.");
      const entries:FileEntry[]=[];
      const handle=await opendir(directory.full);
      let visited=0;
      for await(const entry of handle) {
        if(++visited>MAX_ENTRIES) throw new FileReadError("tooLarge","This folder exceeds the 1,000-entry browsing limit.");
        if(entry.isSymbolicLink() || (!entry.isDirectory() && !entry.isFile()) || entry.name.startsWith(".") || (entry.isDirectory() && hiddenDirectories.has(entry.name))) continue;
        entries.push({name:entry.name,path:[directory.path,entry.name].filter(Boolean).join("/"),kind:entry.isDirectory() ? "directory" : "file"});
      }
      const ignored=await ignoredEntries(directory.full,entries.map(entry=>entry.name));
      return entries.filter(entry=>!ignored.has(entry.name)).sort((a,b)=>Number(b.kind==="directory")-Number(a.kind==="directory") || a.name.localeCompare(b.name));
    } catch(error) {throw safeError(error);}
  }
  async read(projectPath:string,path:string):Promise<FileSnapshot> {
    try {
      const file=await readTarget(projectPath,path);
      if(!(await stat(file.full)).isFile()) throw new FileReadError("notFile","Choose a regular text file.");
      const handle=await open(file.full,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
      try {
        const info=await handle.stat();
        if(!info.isFile()) throw new FileReadError("notFile","Choose a regular text file.");
        if(info.size>MAX_BYTES) throw new FileReadError("tooLarge","This file exceeds the 1 MiB viewing limit. Open it in your IDE.");
        const buffer=Buffer.alloc(MAX_BYTES+1);
        let length=0;
        while(length<buffer.length) {
          const {bytesRead}=await handle.read(buffer,length,buffer.length-length,null);
          if(!bytesRead) break;
          length+=bytesRead;
        }
        if(length>MAX_BYTES) throw new FileReadError("tooLarge","This file exceeds the 1 MiB viewing limit. Open it in your IDE.");
        const bytes=buffer.subarray(0,length);
        let content:string;
        try {
          if(bytes.includes(0)) throw new Error("Binary");
          content=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
          if(isMedia(path,content) || isMedia(file.path,content)) throw new Error("PDF or image");
        } catch {throw new FileReadError("unsupported","Only UTF-8 text files can be viewed here. Open this file in another application.");}
        return {path:file.path,hash:createHash("sha256").update(bytes).digest("hex"),content};
      } finally {await handle.close();}
    } catch(error) {throw safeError(error);}
  }
}
