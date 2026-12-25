import { Readable } from "node:stream";
import { expect, it } from "vitest";
import { readPluginSettings } from "../plugin-settings-pipe.mjs";

function input(text: string) { return Readable.from([Buffer.from(text)]); }

it("accepts private values and the non-secret launch receipt", async () => {
  const values = { example: { key: "sample-secret", enabled: true } };
  const revisions = { example: "test-revision" };
  const unavailable = { other: "another-revision" };

  await expect(readPluginSettings(input(JSON.stringify({ values, revisions, unavailable })))).resolves.toEqual({ values, revisions, unavailable });
});

it("never includes malformed input in an error", async () => {
  await expect(readPluginSettings(input('{"key":"sample-secret"'))).rejects.toThrow(/^Could not read private desktop plugin settings\.$/);
});
