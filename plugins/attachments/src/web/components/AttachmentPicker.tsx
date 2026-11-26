import { useRef } from "react";
import { ActionIcon, Tooltip } from "@mantine/core";
import { IconPaperclip } from "@tabler/icons-react";
import type { ComposerFile } from "@manuelselch/pi-sdk/plugins";

export function AttachmentPicker({ disabled, add }: { disabled: boolean; add(files: readonly ComposerFile[]): void }) {
  const picker = useRef<HTMLInputElement>(null);
  return <><Tooltip label="Attach image"><ActionIcon variant="subtle" color="gray" aria-label="Attach image" disabled={disabled} onClick={() => picker.current?.click()}><IconPaperclip size={19} /></ActionIcon></Tooltip>
    <input ref={picker} hidden type="file" aria-label="Choose images" accept="image/png,image/jpeg,image/webp" multiple onChange={event => { add(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ""; }} />
  </>;
}
