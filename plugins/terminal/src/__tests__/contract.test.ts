import { expect, test } from "vitest";
import { MAX_INPUT_BYTES, terminalContract } from "../contract.js";

test("open accepts only a public session target, never a caller-selected shell or directory", () => {
  expect(terminalContract.methods.open.input.parse({ sessionId: "public-session" })).toEqual({ sessionId: "public-session" });
  for (const extra of [{ cwd: "/tmp" }, { executable: "/bin/sh" }])
    expect(() => terminalContract.methods.open.input.parse({ sessionId: "public-session", ...extra })).toThrow();
});

test("control methods require an explicit terminal generation", () => {
  for (const name of ["start", "stop", "restart", "write", "resize", "read"] as const)
    expect(() => terminalContract.methods[name].input.parse({ sessionId: "public-session" })).toThrow();
});

test("resize and input reject invalid dimensions and oversized requests", () => {
  const target = { sessionId: "public-session", generation: "generation" };
  for (const size of [{ cols: 0, rows: 24 }, { cols: 80, rows: 301 }])
    expect(() => terminalContract.methods.resize.input.parse({ ...target, ...size })).toThrow();
  expect(() => terminalContract.methods.write.input.parse({ ...target, data: "x".repeat(MAX_INPUT_BYTES + 1) })).toThrow();
});

test("reads explicitly choose immediate snapshots or bounded long-polls", () => {
  const target = { sessionId: "public-session", generation: "generation", cursor: 0 };
  for (const wait of [false, true])
    expect(terminalContract.methods.read.input.parse({ ...target, wait })).toEqual({ ...target, wait });
  expect(() => terminalContract.methods.read.input.parse(target)).toThrow();
});

test("read results explicitly carry state, output cursor and history-gap information", () => {
  const state = { generation: "generation", status: "running", cols: 80, rows: 24, exitCode: null };
  expect(terminalContract.methods.read.output.parse({ ok: true, value: { state, data: "hello", cursor: 5, endCursor: 5, historyGap: false } })).toMatchObject({ ok: true });
  expect(() => terminalContract.methods.read.output.parse({ ok: true, value: { state, data: "hello", cursor: 5 } })).toThrow();
});
