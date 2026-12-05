import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { beforeEach, afterEach, expect, it } from "vitest";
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
afterEach(async()=>{await rm(root,{recursive:true,force:true});});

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

it("returns full text and a content hash that changes even for same-sized edits",async()=>{
  const first=await service.read(project,"src/main.ts");
  expect(first).toMatchObject({path:"src/main.ts",content:"export const value = 1;\n"});
  expect(first.hash).toMatch(/^[a-f0-9]{64}$/);
  await writeFile(join(project,"src","main.ts"),"export const value = 2;\n");
  expect((await service.read(project,"src/main.ts")).hash).not.toBe(first.hash);
});
it("rejects traversal, absolute paths and external symlinks",async()=>{
  await symlink(join(root,"secret.txt"),join(project,"outside.txt"));
  for(const path of ["../secret.txt",join(root,"secret.txt"),"src/../../secret.txt"])
    await expect(service.read(project,path)).rejects.toMatchObject({code:"invalidPath"});
  await expect(service.read(project,"outside.txt")).rejects.toMatchObject({code:"outsideProject"});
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
