import { defineRemoteContract, type RemoteContractClient } from "@manuelselch/pi-sdk/plugins";
import { idSchema } from "@manuelselch/pi-sdk/protocol";
import { z } from "zod";
export * from "./project-widget-contract.js";

const preview = z.object({ id: z.string(), name: z.string(), url: z.string() });
const reveal = z.object({ id: z.string(), token: z.string() });
const snapshot = z.object({ previews: z.array(preview), reveal: reveal.nullable() });

export const previewContract = defineRemoteContract({
  id: "browser.previews",
  version: 1,
  methods: {
    list: { input: z.object({ sessionId: idSchema }), output: snapshot },
    stop: { input: z.object({ sessionId: idSchema, id: z.string() }), output: z.boolean() },
  },
});

export type Preview = z.infer<typeof preview>;
export type PreviewSnapshot = z.infer<typeof snapshot>;
export type PreviewClient = RemoteContractClient<typeof previewContract>;
