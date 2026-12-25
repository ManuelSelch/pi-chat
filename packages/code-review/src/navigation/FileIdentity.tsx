import { Tooltip } from "@mantine/core";
import { fileKind } from "./file-kind.js";
import { FileKindIcon } from "./FileTreeRow.js";

export function FileIdentity({path}:{path:string}) {
  const separator=path.lastIndexOf("/");
  return <Tooltip label={path} openDelay={500} withArrow><span className="flex min-w-0 items-center gap-2">
    <FileKindIcon kind={fileKind(path)} size={16}/>
    <span className="min-w-0 truncate text-xs font-semibold text-(--mantine-color-text)">{path.slice(separator+1)}</span>
    {separator>=0 && <span className="min-w-0 shrink-[5] truncate font-mono text-[11px] text-(--mantine-color-dimmed)">{path.slice(0,separator)}</span>}
  </span></Tooltip>;
}
