import { lazy } from "react";
import { Text } from "@mantine/core";
import type { FileSnapshot } from "../../contract.js";
import "@manuelselch/pi-code-review/markdown/styles.css";

const MarkdownPreview=lazy(()=>import("@manuelselch/pi-code-review/markdown").then(module=>({default:module.MarkdownPreview})));

/** Read-only rendering of the loaded snapshot; line comments stay on the source surface.
 *  Loaded lazily so the web entry never imports the renderer or its stylesheet eagerly. */
export function MarkdownFilePreview({file}:{file:FileSnapshot}) {
  return <section aria-label={"Markdown preview for "+file.path} className="flex min-h-0 min-w-0 flex-1 flex-col">
    <div data-files-selection className="min-h-0 flex-1 overflow-auto overscroll-contain">
      <MarkdownPreview content={file.content}/>
    </div>
    <Text size="xs" c="dimmed" className="shrink-0 border-t border-(--mantine-color-default-border) px-3 py-2">Add comments in Source</Text>
  </section>;
}
