import { Tooltip } from "@mantine/core";
import { fileKind } from "./file-kind.js";
import { FileKindIcon } from "./FileTreeRow.js";

export function FileIdentity({path}:{path:string}) {
  const separator=path.lastIndexOf("/");
  return <Tooltip label={path} openDelay={500} withArrow><span className="flex min-w-0 items-center gap-2">
    <FileKindIcon kind={fileKind(path)} size={18}/>
    <span className="min-w-0">
      <span className="block truncate text-[13px] font-semibold text-(--mantine-color-text)">{path.slice(separator+1)}</span>
      <span className="mt-0.5 block truncate font-mono text-[11px] text-(--mantine-color-dimmed)">{separator<0 ? "Project root" : path.slice(0,separator)}</span>
    </span>
  </span></Tooltip>;
}
