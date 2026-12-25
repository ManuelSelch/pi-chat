import { ActionIcon } from "@mantine/core";
import { IconFile, IconGitBranch, IconGitCompare, IconSquarePlus } from "@tabler/icons-react";
import { FileGlyph } from "./Explorer";
import { diffLines, type ProjectFile } from "./data";

const keywords = /("[^"]*"|\b(?:import|export|from|const|function|return|null|type|test|async|await)\b)/g;

function highlight(text: string) {
  return text.split(keywords).map((token, index) => index % 2 === 0 ? token :
    <span key={index} className={token.startsWith('"') ? "code-string" : "code-keyword"}>{token}</span>);
}

interface Props {
  file?: ProjectFile;
  changes: boolean;
  wrap: boolean;
  count: number;
  onOpenTab?: () => void;
}

export function DocumentPane({ file, changes, wrap, count, onOpenTab }: Props) {
  const lines = file ? changes ? diffLines(file) : file.lines.map(text => ({ mark:"", text })) : [];
  const added = lines.filter(line => line.mark === "+").length;
  const removed = lines.filter(line => line.mark === "-").length;
  const segments = file?.path.split("/") ?? [];
  const name = segments.pop();

  return <section className="document" aria-label={changes ? "Diff viewer" : "File viewer"} data-element={changes ? "Diff content" : "In-place file viewer"}>
    {changes && <div className="compare-bar">
      <IconGitBranch size={15} aria-hidden="true"/><strong>Working tree</strong><span>vs. main</span>
      <span className="compare-count">{count} {count === 1 ? "file" : "files"} changed</span>
    </div>}
    {file ? <>
      <header className="document-bar">
        <FileGlyph file={file}/>
        <div className="file-identity"><strong>{name}</strong>{segments.length > 0 && <span>{segments.join("/")}</span>}</div>
        {changes && <div className="diff-counts"><span className="added">+{added}</span><span className="removed">−{removed}</span></div>}
        {onOpenTab && <ActionIcon variant="subtle" color="gray" aria-label="Open in tab" onClick={onOpenTab}><IconSquarePlus size={17}/></ActionIcon>}
      </header>
      <div key={file.path} className="code-surface" data-wrap={wrap} tabIndex={0} aria-label={changes ? "Diff" : "Source"}>
        {lines.map(({ mark, text }, index) => <div key={index} className="source-row" data-mark={mark}>
          <span className="line-number" aria-hidden="true">{index + 1}</span>
          {changes && <span className="line-mark">{mark}</span>}
          <code>{highlight(text || " ")}</code>
        </div>)}
      </div>
    </> : <div className="document-empty">
      {changes ? <IconGitCompare size={28} stroke={1.3}/> : <IconFile size={28} stroke={1.3}/>}
      <span>{changes ? "No changes" : "Select a file"}</span>
    </div>}
  </section>;
}
