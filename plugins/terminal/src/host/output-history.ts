import { MAX_HISTORY_BYTES, MAX_READ_BYTES } from "../contract.js";

/** Absolute UTF-8 byte cursors; readers never consume each other's output. */
export class OutputHistory {
  private data = Buffer.alloc(0);
  private offset = 0;
  private trailingSurrogate = "";
  get end() { return this.offset + this.data.length; }
  get bytes() { return this.data.length; }

  append(text: string): void {
    text = this.trailingSurrogate + text;
    this.trailingSurrogate = "";
    const last = text.charCodeAt(text.length - 1);
    if (last >= 0xd800 && last <= 0xdbff) {
      this.trailingSurrogate = text.slice(-1);
      text = text.slice(0, -1);
    }
    this.data = Buffer.concat([this.data, Buffer.from(text)]);
    let trim = Math.max(0, this.data.length - MAX_HISTORY_BYTES);
    while (trim < this.data.length && (this.data[trim]! & 0xc0) === 0x80) trim++;
    if (trim) this.data = Buffer.from(this.data.subarray(trim));
    this.offset += trim;
  }

  read(cursor: number) {
    if (cursor > this.end) throw new Error("Output cursor is ahead of this terminal.");
    let from = Math.max(0, cursor - this.offset);
    const original = from;
    while (from < this.data.length && (this.data[from]! & 0xc0) === 0x80) from++;
    let to = Math.min(this.data.length, from + MAX_READ_BYTES);
    while (to < this.data.length && (this.data[to]! & 0xc0) === 0x80) to--;
    return {
      data: this.data.subarray(from, to).toString("utf8"),
      cursor: this.offset + to,
      endCursor: this.end,
      historyGap: cursor < this.offset || from !== original,
    };
  }
}
