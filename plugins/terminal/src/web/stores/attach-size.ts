/** Reconcile the emulator's latest geometry before enabling terminal input. */
export async function attachSize(terminal: { cols: number; rows: number }, resize: (size: { cols: number; rows: number }) => Promise<unknown>, current: () => boolean): Promise<void> {
  while (current()) {
    const { cols, rows } = terminal;
    await resize({ cols, rows });
    if (terminal.cols === cols && terminal.rows === rows) return;
  }
}
