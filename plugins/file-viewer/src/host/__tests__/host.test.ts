import {beforeEach,expect,it,vi} from "vitest";
import type {HostPluginContext,RemoteContractImplementation} from "@manuelselch/pi-sdk/plugins";
import {createFileViewerPlugin,FileReadError, type FileService} from "../index.js";
import {fileViewerContract} from "../../contract.js";

let handlers:RemoteContractImplementation<typeof fileViewerContract>;
let getSession:ReturnType<typeof vi.fn<(sessionId:string)=>Promise<{projectPath:string}>>>;
let files:{scan:ReturnType<typeof vi.fn<FileService["scan"]>>;list:ReturnType<typeof vi.fn<FileService["list"]>>;read:ReturnType<typeof vi.fn<FileService["read"]>>};
beforeEach(()=>{
  getSession=vi.fn<(sessionId:string)=>Promise<{projectPath:string}>>().mockResolvedValue({projectPath:"/captured-project"});
  files={scan:vi.fn<FileService["scan"]>().mockResolvedValue([]),list:vi.fn<FileService["list"]>().mockResolvedValue([]),read:vi.fn<FileService["read"]>().mockResolvedValue({path:"test.ts",content:"code",hash:"hash"})};
  const plugin=createFileViewerPlugin({getSession},files);
  const entry=plugin.host!();
  if(entry instanceof Promise) throw new Error("Expected synchronous host loader");
  entry.setup({provide:(_contract:unknown,implementation:typeof handlers)=>{handlers=implementation;},onCleanup:vi.fn()} as unknown as HostPluginContext);
});
it("resolves the explicit runtime project for both reads and browsing",async()=>{
  expect(await handlers.read({sessionId:"origin",path:"test.ts"})).toMatchObject({ok:true,value:{content:"code"}});
  expect(await handlers.list({sessionId:"origin",path:"src"})).toEqual({ok:true,value:[]});
  expect(await handlers.scan({sessionId:"origin"})).toEqual({ok:true,value:[]});
  expect(files.scan).toHaveBeenCalledWith("/captured-project");
  expect(getSession.mock.calls).toEqual([["origin"],["origin"],["origin"]]);
  expect(files.read).toHaveBeenCalledWith("/captured-project","test.ts");
  expect(files.list).toHaveBeenCalledWith("/captured-project","src");
});
it("passes decoded absolute link paths to reads with the explicitly captured session project",async()=>{
  const path="/captured-project/notes # 100% ü.txt";

  expect(await handlers.read({sessionId:"origin",path})).toMatchObject({ok:true});
  expect(getSession).toHaveBeenCalledWith("origin");
  expect(files.read).toHaveBeenCalledWith("/captured-project",path);
});
it("sanitizes unavailable sessions without invoking filesystem methods",async()=>{
  getSession.mockRejectedValue(new Error("private runtime details"));
  expect(await handlers.read({sessionId:"gone",path:"file"})).toEqual({ok:false,error:{code:"sessionUnavailable",message:"This session is no longer available."}});
  expect(files.read).not.toHaveBeenCalled();
});
it("returns safe structured file errors and hides unexpected exception details",async()=>{
  files.read.mockRejectedValueOnce(new FileReadError("outsideProject","Outside project"));
  expect(await handlers.read({sessionId:"origin",path:"file"})).toMatchObject({ok:false,error:{code:"outsideProject",message:"Outside project"}});
  files.list.mockRejectedValueOnce(new Error("secret location"));
  expect(await handlers.list({sessionId:"origin",path:""})).toEqual({ok:false,error:{code:"readFailed",message:"Unable to read this file or folder."}});
});
