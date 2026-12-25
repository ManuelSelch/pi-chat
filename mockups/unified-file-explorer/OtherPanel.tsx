import { IconWorld } from "@tabler/icons-react";

export type OtherView = "browser" | "terminal";

export function OtherPanel({ view }: { view: OtherView }) {
  if (view === "terminal") return <section className="other-panel" aria-label="Terminal" data-element="Example terminal panel">
    <pre className="terminal-output"><span>pi-chat</span>{" $ git status --short\n M src/review/file-explorer.tsx\n A src/review/file-row.tsx\n D src/review/legacy-list.tsx\n M tests/explorer.spec.ts\n\n"}<span>pi-chat</span>{" $ "}</pre>
  </section>;
  return <section className="other-panel" aria-label="Browser" data-element="Example browser panel">
    <header className="document-bar browser-address"><IconWorld size={15} aria-hidden="true"/><span>localhost:3000/docs</span></header>
    <article className="browser-page"><p>Pi Chat Docs</p><h1>Review a change</h1>
      <p>Open Changes to compare your working tree with its base. Select a changed file to jump to its diff.</p>
    </article>
  </section>;
}
