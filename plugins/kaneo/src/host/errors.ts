export class KaneoFailure extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}
export function incompatible(): never {
  throw new KaneoFailure("incompatible-api", "Kaneo returned an unsupported response or task status. Check the configured instance API.");
}
