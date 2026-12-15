export function ChangeCounts({added,removed,className="",columns}:{added:number;removed:number;className?:string;columns?:string}) {
  const layout=columns ? "inline-grid gap-[5px] text-right" : "inline-flex justify-end gap-2";
  return <span aria-label={added+" lines added, "+removed+" lines deleted"} style={columns ? {gridTemplateColumns:columns} : undefined}
    className={layout+" shrink-0 whitespace-nowrap font-mono text-[11px] tabular-nums "+className}>
    <span className="text-(--pi-diff-added)">+{added}</span><span className="text-(--pi-diff-removed)">−{removed}</span>
  </span>;
}
