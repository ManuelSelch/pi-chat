import { expect, test } from "vitest";
import { ExitChannel } from "../exit-channel.js";
const marker = "\u001b]777;pi-terminal-exit;owned-generation;17\u0007";

test("strips a supervisor exit marker across every possible PTY chunk boundary", () => {
  for (let split = 0; split <= marker.length; split++) {
    const channel = new ExitChannel("owned-generation");
    const first = channel.push("last output\r\n" + marker.slice(0, split));
    const second = channel.push(marker.slice(split));
    expect(first.data + second.data).toBe("last output\r\n");
    expect(first.exitCode ?? second.exitCode).toBe(17);
  }
});

test("passes unrelated ANSI and other generations through without stopping the terminal", () => {
  const channel = new ExitChannel("different-generation");
  const data = "\u001b[32m🙂green\u001b[0m\r\n" + marker;
  expect(channel.push(data)).toEqual({ data, exitCode: null });
});

test("does not buffer unbounded malformed marker data", () => {
  const channel = new ExitChannel("owned-generation");
  const data = marker.slice(0, -3) + "not-an-exit-code".repeat(100);
  expect(channel.push(data)).toEqual({ data, exitCode: null });
});
