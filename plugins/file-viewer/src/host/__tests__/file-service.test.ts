import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { FileService } from "../file-service.js";

let root:string;
let project:string;
let service:FileService;
beforeEach(async()=>{
  root=await mkdtemp(join(tmpdir(),"pi-files-"));project=join(root,"project");service=new FileService();
  await mkdir(join(project,"src"),{recursive:true});
  await writeFile(join(project,"src","main.ts"),"export const value = 1;\n");
  await writeFile(join(project,"README.md"),"# Project\n");
  await writeFile(join(root,"secret.txt"),"outside");
});
afterEach(async()=>{vi.unstubAllEnvs();await rm(root,{recursive:true,force:true});});

it("browses one level, directories first, including unchanged files without Git",async()=>{
  expect(await service.list(project,"")).toEqual([
    {name:"src",path:"src",kind:"directory"},
    {name:"README.md",path:"README.md",kind:"file"},
  ]);
  expect(await service.list(project,"src")).toEqual([{name:"main.ts",path:"src/main.ts",kind:"file"}]);
});
it("hides dotfiles and dotfolders even outside Git",async()=>{
  await writeFile(join(project,".env"),"SECRET=example");
  await mkdir(join(project,".config"));

  expect((await service.list(project,"")).map(entry=>entry.name)).toEqual(["src","README.md"]);
});

it("uses Git ignore rules, nested overrides and negations without hiding ordinary untracked files",async()=>{
  execFileSync("git",["init","--quiet",project]);
  await writeFile(join(project,".gitignore"),"dist/\n*.log\n!keep.log\n");
  await mkdir(join(project,"dist"));
  await writeFile(join(project,"build.log"),"ignored");
  await writeFile(join(project,"keep.log"),"visible");
  await writeFile(join(project,"notes.txt"),"untracked");
  await writeFile(join(project,"src",".gitignore"),"*.generated.ts\n!keep.generated.ts\n");
  await writeFile(join(project,"src","api.generated.ts"),"ignored");
  await writeFile(join(project,"src","keep.generated.ts"),"visible");

  expect((await service.list(project,"")).map(entry=>entry.name)).toEqual(["src","keep.log","notes.txt","README.md"]);
  expect((await service.list(project,"src")).map(entry=>entry.name)).toEqual(["keep.generated.ts","main.ts"]);
});

it("uses system Git when PATH points at an untrusted executable",async()=>{
  execFileSync("/usr/bin/git",["init","--quiet",project]);
  await writeFile(join(project,".gitignore"),"build.log\n");
  await writeFile(join(project,"build.log"),"ignored");
  await writeFile(join(root,"git"),"#!/bin/sh\nexit 0\n",{mode:0o700});
  vi.stubEnv("PATH",root);

  expect((await service.list(project,"")).map(entry=>entry.name)).toEqual(["src","README.md"]);
});

it("rechecks ignore rules on refresh and handles literal unusual filenames",async()=>{
  execFileSync("git",["init","--quiet",project]);
  await writeFile(join(project,".gitignore"),"*.tmp\n");
  await writeFile(join(project,"-cache.tmp"),"ignored");
  await writeFile(join(project,"two words.tmp"),"ignored");
  await writeFile(join(project,"visible file.ts"),"visible");
  expect((await service.list(project,"")).map(entry=>entry.name)).toEqual(["src","README.md","visible file.ts"]);

  await writeFile(join(project,".gitignore"),"");
  expect((await service.list(project,"")).map(entry=>entry.name)).toEqual(["src","-cache.tmp","README.md","two words.tmp","visible file.ts"]);
});

it("scans nested files without reading contents and respects the same hidden/ignore exclusions",async()=>{
  execFileSync("git",["init","--quiet",project]);
  await writeFile(join(project,".gitignore"),"dist/\n");
  await mkdir(join(project,"dist"));
  await writeFile(join(project,"dist","generated.js"),"ignored");
  await mkdir(join(project,"src","__tests__"));
  await writeFile(join(project,"src","__tests__","main.test.ts"),"test");
  const read=vi.spyOn(service,"read");

  const files=await service.scan(project);

  expect(files.map(file=>file.path).sort()).toEqual(["README.md","src/__tests__/main.test.ts","src/main.ts"]);
  expect(files.every(file=>file.kind==="file")).toBe(true);
  expect(read).not.toHaveBeenCalled();
});

it("fails an entire scan on inaccessible folders instead of returning partial categories",async()=>{
  vi.spyOn(service,"list").mockImplementation(async(_project,path)=>{
    if(path==="src") throw new Error("Cannot list");
    return [{name:"src",path:"src",kind:"directory"},{name:"README.md",path:"README.md",kind:"file"}];
  });

  await expect(service.scan(project)).rejects.toMatchObject({code:"readFailed"});
});

it("bounds whole-project category discovery instead of silently truncating",async()=>{
  vi.spyOn(service,"list").mockImplementation(async(_project,path)=>path==="" ?
    Array.from({length:11},(_,index)=>({name:"folder"+index,path:"folder"+index,kind:"directory" as const})) :
    Array.from({length:1000},(_,index)=>({name:index+".ts",path:path+"/"+index+".ts",kind:"file" as const})));

  await expect(service.scan(project)).rejects.toMatchObject({code:"tooLarge"});
});

it("bounds folder-only scans and checks elapsed time between listings",async()=>{
  const listing=vi.spyOn(service,"list").mockImplementation(async(_project,path)=>[{name:"next",path:path+"/next",kind:"directory"}]);
  await expect(service.scan(project)).rejects.toMatchObject({code:"tooLarge"});

  listing.mockImplementation(async()=>{vi.spyOn(Date,"now").mockReturnValue(20000);return [];});
  const now=vi.spyOn(Date,"now").mockReturnValue(0);
  try {await expect(service.scan(project)).rejects.toMatchObject({code:"tooLarge"});}
  finally {now.mockRestore();}
});

it("returns full text and a content hash that changes even for same-sized edits",async()=>{
  const first=await service.read(project,"src/main.ts");
  expect(first).toMatchObject({path:"src/main.ts",content:"export const value = 1;\n"});
  expect(first.hash).toMatch(/^[a-f0-9]{64}$/);
  await writeFile(join(project,"src","main.ts"),"export const value = 2;\n");
  expect((await service.read(project,"src/main.ts")).hash).not.toBe(first.hash);
});
it("reads absolute and normalized relative paths as canonical project-relative snapshots",async()=>{
  for(const path of [join(project,"src","main.ts"),"src/../README.md","missing/../README.md"]){
    const expected=path.endsWith("main.ts") ? "src/main.ts" : "README.md";

    expect(await service.read(project,path)).toEqual(await service.read(project,expected));
  }
});
it("rejects lexical escapes even when an outside symlink points back into the project",async()=>{
  await symlink(join(project,"README.md"),join(root,"back.md"));

  for(const path of ["../secret.txt",join(root,"secret.txt"),"src/../../secret.txt","../back.md",join(root,"back.md"),join(root,"project-other","missing")])
    await expect(service.read(project,path)).rejects.toMatchObject({code:"outsideProject"});
});
it("rejects canonical escapes through file and directory symlinks",async()=>{
  await symlink(join(root,"secret.txt"),join(project,"outside.txt"));
  await symlink(root,join(project,"outside"));

  for(const path of ["outside.txt",join(project,"outside.txt"),"outside/secret.txt"])
    await expect(service.read(project,path)).rejects.toMatchObject({code:"outsideProject"});
});
it("supports captured symlink project roots and internal symlinks",async()=>{
  await symlink(project,join(root,"session"));
  await symlink(join(project,"README.md"),join(project,"internal.md"));

  expect(await service.read(join(root,"session"),join(root,"session","internal.md"))).toEqual(await service.read(project,"README.md"));
});
it("keeps listing paths strictly project-relative without traversal",async()=>{
  for(const path of [join(project,"src"),"src/../src","../project/src"])
    await expect(service.list(project,path)).rejects.toMatchObject({code:"invalidPath"});
});
it("rejects malformed read paths without parsing file URLs",async()=>{
  for(const path of ["src\\main.ts","README.md\u0000","README.md\n"])
    await expect(service.read(project,path)).rejects.toMatchObject({code:"invalidPath"});
  await expect(service.read(project,"file://"+join(project,"README.md"))).rejects.toMatchObject({code:"notFound"});
});
it.each([
  ["document.pdf","plain ASCII"],
  ["picture.PNG","plain ASCII"],
  ["vector.svg","<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"],
  ["pdf.txt","%PDF-1.7\nASCII PDF content\n%%EOF"],
  ["gif.txt","GIF89aASCII image content"],
  ["bitmap.txt","P1\n2 2\n0 1 1 0\n"],
  ["pixmap.txt","/* XPM */\nstatic char * image[] = {};"],
  ["empty-vector.txt","\ufeff<svg/>"],
  ["vector.txt","<?xml version=\"1.0\"?>\n<!-- image -->\n<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>"],
])("rejects PDF/image files even with valid ASCII UTF-8: %s",async(name,content)=>{
  await writeFile(join(project,name),content);

  await expect(service.read(project,name)).rejects.toMatchObject({code:"unsupported"});
});
it("rejects image extensions on both the requested alias and canonical target",async()=>{
  await writeFile(join(project,"image.svg"),"ASCII content");
  await symlink(join(project,"image.svg"),join(project,"alias.txt"));
  await symlink(join(project,"README.md"),join(project,"alias.pdf"));

  for(const path of ["alias.txt","alias.pdf"])
    await expect(service.read(project,path)).rejects.toMatchObject({code:"unsupported"});
});
it("preserves decoded filenames and accepts ordinary UTF-8/XML text",async()=>{
  const name="notes # 100% ü.xml";
  const content="<?xml version=\"1.0\"?><notes>ü</notes>\n";
  await writeFile(join(project,name),content);

  expect(await service.read(project,join(project,name))).toMatchObject({path:name,content});
});
it("reads the full 1 MiB boundary without truncation",async()=>{
  const content="a".repeat(1024*1024-2)+"ü";
  await writeFile(join(project,"boundary.txt"),content);

  expect((await service.read(project,"boundary.txt")).content).toBe(content);
});
it("does not traverse symlinks or expensive generated directories in listings",async()=>{
  await symlink(join(root,"project"),join(project,"loop"));
  await mkdir(join(project,".git"));await mkdir(join(project,"node_modules"));
  expect((await service.list(project,"")).map(entry=>entry.name)).toEqual(["src","README.md"]);
});
it("rejects binary, invalid UTF-8, oversized files and non-files instead of truncating",async()=>{
  await writeFile(join(project,"binary"),Buffer.from([65,0,66]));
  await writeFile(join(project,"invalid"),Buffer.from([0xff,0xfe]));
  await writeFile(join(project,"large"),Buffer.alloc(1024*1024+1,65));
  await expect(service.read(project,"binary")).rejects.toMatchObject({code:"unsupported"});
  await expect(service.read(project,"invalid")).rejects.toMatchObject({code:"unsupported"});
  await expect(service.read(project,"large")).rejects.toMatchObject({code:"tooLarge"});
  await expect(service.read(project,"src")).rejects.toMatchObject({code:"notFile"});
  await expect(service.list(project,"README.md")).rejects.toMatchObject({code:"notDirectory"});
});
it("reports missing files and refuses oversized directory listings",async()=>{
  await expect(service.read(project,"missing")).rejects.toMatchObject({code:"notFound"});
  await mkdir(join(project,"many"));
  await Promise.all(Array.from({length:1001},(_,index)=>writeFile(join(project,"many",String(index)),"")));
  await expect(service.list(project,"many")).rejects.toMatchObject({code:"tooLarge"});
});
