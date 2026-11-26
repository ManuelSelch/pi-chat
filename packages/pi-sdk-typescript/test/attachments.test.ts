import { expect, it } from "vitest";
import { requestSchema, snapshotSchema } from "../src/protocol/v2.js";
const snapshot = {
  sessionId: "runtime", throughSequence: 0, projectPath: "/project", messages: [],
  runtime: { status: "idle" }, steeringMessages: [],
  settings: { model: "p/m", availableModels: ["p/m"], thinkingLevel: "off", availableThinkingLevels: ["off"] }, commands: [], prompts: [],
};

const send = (message: string, attachments: unknown[]) => ({ version: 2, type: "request", requestId: "r", method: "message.send", sessionId: "s", params: { message, attachments } });

it("preserves attachment references and permits an image-only prompt", () => {
  const attachments = [{ provider: "attachments", id: "uploaded-image" }];

  expect(requestSchema.parse(send("", attachments)).params).toEqual({ message: "", attachments });
  expect(requestSchema.safeParse(send("", [])).success).toBe(false);
  expect(requestSchema.safeParse(send("hello", Array(5).fill(attachments[0]))).success).toBe(false);
});

it("projects image metadata without copying image bytes into snapshots", () => {
  const image = { index: 0, mimeType: "image/png" };
  const parsed = snapshotSchema.parse({ ...snapshot, messages: [{ id: "u", role: "user", text: "", images: [image] }] });

  expect(parsed.messages[0]).toMatchObject({ images: [image] });
});
