import { expect, it } from "vitest";
import { comparisonSchema, diffViewerContract } from "../contract.js";

it("rejects unknown modes, option-like branches and non-object commit identities",()=>{
  expect(comparisonSchema.safeParse({kind:"branch",ref:"--output=/tmp/x"}).success).toBe(false);
  expect(comparisonSchema.safeParse({kind:"commit",sha:"HEAD; rm -rf /"}).success).toBe(false);
  expect(comparisonSchema.safeParse({kind:"split"}).success).toBe(false);
  expect(comparisonSchema.safeParse({kind:"uncommitted",ref:"main"}).success).toBe(false);
});
it("validates document identities, sides and nullable content without compatibility fields",()=>{
  const method = diffViewerContract.methods.document;
  const input = {projectPath:"/repo",comparison:{kind:"uncommitted"},baseCommit:"a".repeat(40),path:"guide.md",side:"before"};
  expect(diffViewerContract.version).toBe(3);
  expect(method.input.parse(input)).toEqual(input);
  for (const change of [{baseCommit:"HEAD"},{baseCommit:""},{side:"old"},{path:""},{path:"bad\0path"},{oldPath:"old.md"}])
    expect(method.input.safeParse({...input,...change}).success).toBe(false);
  expect(method.input.safeParse({...input,baseCommit:"b".repeat(64),side:"after"}).success).toBe(true);
  expect(method.input.safeParse({projectPath:"/repo",comparison:{kind:"uncommitted"},path:"guide.md",side:"before"}).success).toBe(false);
  expect(method.output.parse({ok:true,value:{content:null}})).toEqual({ok:true,value:{content:null}});
  expect(method.output.parse({ok:true,value:{content:"complete\n"}})).toEqual({ok:true,value:{content:"complete\n"}});
  expect(method.output.safeParse({ok:true,value:{}}).success).toBe(false);
});
it("accepts opaque full commit IDs while keeping labels out of RPC comparison identity",()=>{
  expect(comparisonSchema.parse({kind:"commit",sha:"a".repeat(40)})).toEqual({kind:"commit",sha:"a".repeat(40)});
  expect(diffViewerContract.methods.commits.input.parse({projectPath:"/repo"})).toEqual({projectPath:"/repo"});
  expect(diffViewerContract.methods.commits.input.safeParse({projectPath:"/repo",query:"fix",offset:50}).success).toBe(false);
});
