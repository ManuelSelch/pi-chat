import { z } from "zod";
import { idSchema } from "@manuelselch/pi-sdk/protocol";
import { defineRemoteContract, type RemoteContractClient } from "@manuelselch/pi-sdk/plugins";

const path = z.string().max(4096).refine(value=>!/[\u0000-\u001f\u007f]/.test(value),"Invalid path");
const entry = z.object({name:z.string(),path,kind:z.enum(["directory","file"])});
const snapshot = z.object({path,hash:z.string(),content:z.string()});
const error = z.object({code:z.enum(["sessionUnavailable","invalidPath","outsideProject","notFound","permissionDenied","notFile","notDirectory","tooLarge","unsupported","readFailed"]),message:z.string()});
const result = <T extends z.ZodType>(value:T)=>z.discriminatedUnion("ok",[z.object({ok:z.literal(true),value}),z.object({ok:z.literal(false),error})]);

export const fileViewerContract = defineRemoteContract({
  id:"file-viewer",version:1,methods:{
    list:{input:z.object({sessionId:idSchema,path}),output:result(z.array(entry))},
    scan:{input:z.object({sessionId:idSchema}),output:result(z.array(entry))},
    read:{input:z.object({sessionId:idSchema,path}),output:result(snapshot)},
  },
});
export type FileEntry = z.infer<typeof entry>;
export type FileSnapshot = z.infer<typeof snapshot>;
export type FileViewerClient = RemoteContractClient<typeof fileViewerContract>;
export type FileErrorCode = z.infer<typeof error>["code"];
