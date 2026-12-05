export function ChangeCounts({added,removed,className=""}:{added:number;removed:number;className?:string}) {
  return <span aria-label={added+" lines added, "+removed+" lines deleted"} className={"inline-flex shrink-0 justify-end gap-2 whitespace-nowrap font-mono text-[11px] tabular-nums "+className}>
    <span className="text-(--pi-diff-added)">+{added}</span><span className="text-(--pi-diff-removed)">−{removed}</span>
  </span>;
}
