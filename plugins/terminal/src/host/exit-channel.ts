/** Strip only this supervisor's private exit marker, including split PTY chunks. */
export class ExitChannel {
  private pending = "";
  private readonly prefix: string;
  constructor(generation: string) { this.prefix = `\u001b]777;pi-terminal-exit;${generation};`; }
  push(chunk: string): { data: string; exitCode: number | null } {
    const text = this.pending + chunk;
    this.pending = "";
    const start = text.indexOf(this.prefix);
    if (start >= 0) {
      const end = text.indexOf("\u0007", start + this.prefix.length);
      if (end >= 0) {
        const code = text.slice(start + this.prefix.length, end);
        if (/^\d{1,3}$/.test(code)) return { data: text.slice(0, start) + text.slice(end + 1), exitCode: Number(code) };
      } else if (text.length - start <= this.prefix.length + 3) {
        this.pending = text.slice(start);
        return { data: text.slice(0, start), exitCode: null };
      }
    }
    for (let count = Math.min(text.length, this.prefix.length - 1); count > 0; count--) {
      if (!this.prefix.startsWith(text.slice(-count))) continue;
      this.pending = text.slice(-count);
      return { data: text.slice(0, -count), exitCode: null };
    }
    return { data: text, exitCode: null };
  }
}
