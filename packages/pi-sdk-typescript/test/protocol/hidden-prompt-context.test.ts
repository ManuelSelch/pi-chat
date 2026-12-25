import { expect, it } from "vitest";
import { operationSchemas } from "../../src/protocol/v2.js";

const prompt = operationSchemas["message.send"].params;

it("accepts hidden context only with an ordinary text prompt", () => {
  expect(prompt.parse({ message: " Review this ", hiddenContext: " File anchors " })).toEqual({
    message: "Review this", hiddenContext: "File anchors",
  });
  for (const message of [" ", " /help", " !pwd"]) {
    expect(prompt.safeParse({ message, hiddenContext: "File anchors" }).success).toBe(false);
  }
  expect(prompt.safeParse({ message: "Review this", hiddenContext: " " }).success).toBe(false);
  expect(prompt.safeParse({ message: "Review this" }).success).toBe(true);
});

it("limits visible text and hidden context to the combined prompt limit", () => {
  const hiddenContext = "a".repeat(1_048_575);

  expect(prompt.safeParse({ message: "x", hiddenContext }).success).toBe(true);
  expect(prompt.safeParse({ message: "xx", hiddenContext }).success).toBe(false);
});
