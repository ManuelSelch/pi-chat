import { expect, test } from "vitest";
import { MAX_HISTORY_BYTES, MAX_READ_BYTES } from "../../contract.js";
import { OutputHistory } from "../output-history.js";

test("keeps independent byte cursors and preserves Unicode and ANSI across bounded chunks", () => {
  const history = new OutputHistory();
  const source = "🧪é\u001b[32mOK\u001b[0m".repeat(9000);
  history.append(source);
  let cursor = 0;
  let reconstructed = "";
  while (cursor < history.end) {
    const result = history.read(cursor);
    expect(Buffer.byteLength(result.data)).toBeLessThanOrEqual(MAX_READ_BYTES);
    expect(result.historyGap).toBe(false);
    expect(history.read(cursor)).toEqual(result);
    reconstructed += result.data;
    cursor = result.cursor;
  }
  expect(reconstructed).toBe(source);
});

test("retains at most the byte cap and explicitly reports a stale cursor", () => {
  const history = new OutputHistory();
  history.append("🙂".repeat(MAX_HISTORY_BYTES));
  const result = history.read(0);
  expect(history.bytes).toBeLessThanOrEqual(MAX_HISTORY_BYTES);
  expect(result.historyGap).toBe(true);
  expect(result.data).not.toContain("\ufffd");
  expect(result.cursor).toBeGreaterThan(MAX_HISTORY_BYTES);
});

test("joins surrogate pairs split between PTY events", () => {
  const history = new OutputHistory();
  history.append("\ud83d");
  expect(history.read(0).data).toBe("");
  history.append("\ude42");
  expect(history.read(0).data).toBe("🙂");
});

test("rejects a future cursor and identifies a cursor inside a UTF-8 character", () => {
  const history = new OutputHistory();
  history.append("🙂text");
  expect(() => history.read(100)).toThrow("ahead");
  expect(history.read(1)).toMatchObject({ data: "text", historyGap: true, cursor: 8 });
});
