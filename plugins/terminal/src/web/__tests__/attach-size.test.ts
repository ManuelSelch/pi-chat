import { expect, test } from "vitest";
import { attachSize } from "../stores/attach-size.js";

test("flushes geometry changed during the initial resize response before input can start", async () => {
  const terminal = { cols: 80, rows: 24 };
  const sent: { cols: number; rows: number }[] = [];
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const attachment = attachSize(terminal, async size => { sent.push(size); if (sent.length === 1) await pending; }, () => true);

  terminal.cols = 120;
  terminal.rows = 40;
  release();
  await attachment;

  expect(sent).toEqual([{ cols: 80, rows: 24 }, { cols: 120, rows: 40 }]);
});

test("does not send further resizes after attachment cancellation", async () => {
  const terminal = { cols: 80, rows: 24 };
  const sent: { cols: number; rows: number }[] = [];
  let active = true;
  await attachSize(terminal, async size => { sent.push(size); terminal.cols = 120; active = false; }, () => active);
  expect(sent).toEqual([{ cols: 80, rows: 24 }]);
});
