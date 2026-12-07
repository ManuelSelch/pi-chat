import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { Comparison } from "../../contract.js";
import { GitService } from "../git-service.js";

let root: string;
const service = new GitService();
const working: Comparison = {kind:"uncommitted"};
function git(...args: string[]) {
  return execFileSync("git", ["-C",root,"-c","user.name=Test","-c","user.email=test@example.invalid",...args], {encoding:"utf8"}).trim();
}
async function write(path: string, text: string | Buffer) {
  await mkdir(dirname(join(root,path)),{recursive:true});
  await writeFile(join(root,path),text);
}
function commit() { git("add","-A"); git("commit","--allow-empty","-qm","Test"); return git("rev-parse","HEAD"); }
async function document(path: string, side: "before" | "after", comparison = working) {
  const {baseCommit} = await service.diff(root,comparison);
  return service.document(root,comparison,baseCommit,path,side);
}
beforeEach(async()=>{ root = await mkdtemp(join(tmpdir(),"pi-document-")); git("init","-q","--initial-branch=main"); });
afterEach(async()=>{ await rm(root,{recursive:true,force:true}); });

it("loads complete historical contents beyond patch hunks, never the worktree for commits",async()=>{
  const before = Array.from({length:100},(_,i)=>`line ${i}\n`).join("");
  const after = before.replace("line 50\n","changed\n");
  await write("guide.md",before); commit();
  await write("guide.md",after); const sha = commit();
  await write("guide.md","later\n"); commit(); await write("guide.md","worktree\n");
  const comparison: Comparison = {kind:"commit",sha};
  expect(await document("guide.md","before",comparison)).toEqual({content:before});
  expect(await document("guide.md","after",comparison)).toEqual({content:after});
});
it("uses rename oldPath for before and the selected name for after",async()=>{
  await write("old.md","one\ntwo\nthree\nfour\n"); commit();
  git("mv","old.md","new.md"); await write("new.md","one\ntwo\nthree\nchanged\n");
  const sha = commit(); await write("new.md","working");
  const comparison: Comparison = {kind:"commit",sha};
  expect(await document("new.md","before",comparison)).toEqual({content:"one\ntwo\nthree\nfour\n"});
  expect(await document("new.md","after",comparison)).toEqual({content:"one\ntwo\nthree\nchanged\n"});
});
it("loads staged renames from the worktree and untracked files including empty text",async()=>{
  await write("old.md","text\n"); commit(); git("mv","old.md","new.md");
  expect(await document("new.md","before")).toEqual({content:"text\n"});
  expect(await document("new.md","after")).toEqual({content:"text\n"});
  await write("empty.md","");
  expect(await document("empty.md","before")).toEqual({content:null});
  expect(await document("empty.md","after")).toEqual({content:""});
});
it("returns absent sides for additions, deletions, root commits and unborn repositories",async()=>{
  await write("guide.md","first\n");
  expect(await document("guide.md","before")).toEqual({content:null});
  expect(await document("guide.md","after")).toEqual({content:"first\n"});
  const sha = commit();
  expect(await document("guide.md","before",{kind:"commit",sha})).toEqual({content:null});
  expect(await document("guide.md","after",{kind:"commit",sha})).toEqual({content:"first\n"});
  await rm(join(root,"guide.md"));
  expect(await document("guide.md","before")).toEqual({content:"first\n"});
  expect(await document("guide.md","after")).toEqual({content:null});
  const deleted = commit();
  expect(await document("guide.md","before",{kind:"commit",sha:deleted})).toEqual({content:"first\n"});
  expect(await document("guide.md","after",{kind:"commit",sha:deleted})).toEqual({content:null});
});
it("uses branch merge-base for before and the worktree, not the branch tip, for after",async()=>{
  await write("guide.md","base\n"); commit(); git("checkout","-qb","feature");
  await write("guide.md","feature\n"); commit();
  git("checkout","-q","main"); await write("guide.md","upstream\n"); commit(); git("checkout","-q","feature");
  await write("guide.md","working\n");
  const comparison: Comparison = {kind:"branch",ref:"refs/heads/main"};
  expect(await document("guide.md","before",comparison)).toEqual({content:"base\n"});
  expect(await document("guide.md","after",comparison)).toEqual({content:"working\n"});
});
it("rejects stale bases, non-object identities and paths outside the comparison",async()=>{
  await write("unchanged.md","same"); await write("guide.md","base"); const base = commit();
  await write("guide.md","changed");
  for (const path of ["unchanged.md","missing.md","../guide.md","/guide.md","a/../guide.md","guide.md\0"]) {
    await expect(service.document(root,working,base,path,"after")).rejects.toMatchObject({code:"operationFailed"});
  }
  await expect(service.document(root,working,"HEAD","guide.md","before")).rejects.toMatchObject({code:"invalidBase"});
  await expect(service.document(root,working,"0".repeat(40),"guide.md","before")).rejects.toMatchObject({code:"invalidBase"});
  commit(); await write("guide.md","new work");
  await expect(service.document(root,working,base,"guide.md","before")).rejects.toMatchObject({code:"invalidBase"});
});
it("reads symlink text without following targets in either revision",async()=>{
  await symlink("/unreadable-target",join(root,"guide.md")); commit();
  await rm(join(root,"guide.md")); await symlink("/another-target",join(root,"guide.md"));
  expect(await document("guide.md","before")).toEqual({content:"/unreadable-target"});
  expect(await document("guide.md","after")).toEqual({content:"/another-target"});
});
it("rejects a stale branch merge-base instead of silently reading a newer revision",async()=>{
  await write("guide.md","base\n"); commit(); git("checkout","-qb","feature");
  await write("guide.md","feature\n"); const tip = commit();
  const comparison: Comparison = {kind:"branch",ref:"refs/heads/main"};
  const {baseCommit} = await service.diff(root,comparison);
  git("update-ref","refs/heads/main",tip); await write("guide.md","working\n");
  await expect(service.document(root,comparison,baseCommit,"guide.md","before")).rejects.toMatchObject({code:"invalidBase"});
});
it("accepts exactly 2 MiB without truncation and rejects oversized untracked documents",async()=>{
  const text = "a".repeat(2*1024*1024);
  await write("guide.md",text); const sha = commit();
  const comparison: Comparison = {kind:"commit",sha};
  const {baseCommit} = await service.diff(root,working);
  expect((await service.document(root,comparison,git("hash-object","-t","tree","--stdin"),"guide.md","after")).content).toBe(text);
  await write("new.md",text);
  expect((await service.document(root,working,baseCommit,"new.md","after")).content).toBe(text);
  await write("new.md",text+"a");
  await expect(service.document(root,working,baseCommit,"new.md","after")).rejects.toMatchObject({code:"tooLarge"});
});
it("rejects binary content and complete documents over 2 MiB even with small patches",async()=>{
  await write("guide.md",Buffer.from([65,0,66])); const binary = commit();
  await expect(document("guide.md","after",{kind:"commit",sha:binary})).rejects.toMatchObject({code:"operationFailed"});
  const text = "line\n".repeat(430000);
  await write("guide.md",text); const base = commit();
  await write("guide.md",text.replace("line\n","edit\n"));
  await expect(service.document(root,working,base,"guide.md","before")).rejects.toMatchObject({code:"tooLarge"});
  await expect(service.document(root,working,base,"guide.md","after")).rejects.toMatchObject({code:"tooLarge"});
});
