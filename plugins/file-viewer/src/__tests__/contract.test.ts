import {expect,it} from "vitest";
import {fileViewerContract} from "../contract.js";
it("requires a session and validates paths and structured results",()=>{
  const {list,read}=fileViewerContract.methods;
  expect(list.input.parse({sessionId:"session",path:""})).toEqual({sessionId:"session",path:""});
  for(const input of [{path:"a"},{sessionId:"",path:"a"},{sessionId:"s",path:"a\u0000b"},{sessionId:"s",path:"a".repeat(4097)}])
    expect(()=>read.input.parse(input)).toThrow();
  expect(read.output.parse({ok:true,value:{path:"a",content:"text",hash:"hash"}})).toMatchObject({ok:true});
  expect(()=>list.output.parse({ok:true,value:[{name:"a",path:"a",kind:"symlink"}]})).toThrow();
  expect(()=>read.output.parse({ok:false,error:{code:"internal",message:"private"}})).toThrow();
});
