import { Fragment, useEffect, useRef } from "react";
import { ActionIcon, Group, SegmentedControl, Text, Textarea, UnstyledButton } from "@mantine/core";
import { IconCheck, IconFile, IconMessagePlus, IconPlus, IconTextWrap, IconX } from "@tabler/icons-react";
import { fileName, files } from "./demo";

export type ReviewDraft = { path: string; line: number; text: string; saved: boolean };
export type LineTarget = { path: string; line: number };
type Props = {
  path?: string;
  target: LineTarget | null;
  wrap: boolean;
  onWrap(): void;
  markdownPreview: boolean;
  onMarkdownPreview(value: boolean): void;
  drafts: ReviewDraft[];
  onDraft(draft: ReviewDraft): void;
  onRemove(line: number): void;
};

function SourceText({ text }: { text: string }) {
  return <>{text.split(/(\/\/.*|"[^"\n]*"|\b(?:import|from|export|async|await|function|const|return|interface|string|number|type)\b)/g).map((token, index) =>
    <span key={index} className={token.startsWith("//") ? "comment-token" : token.startsWith('"') ? "string-token" : index % 2 !== 0 ? "keyword-token" : undefined}>{token}</span>
  )}</>;
}

export function SourcePane({ path, target, wrap, onWrap, markdownPreview, onMarkdownPreview, drafts, onDraft, onRemove }: Props) {
  const lineRef = useRef<HTMLDivElement>(null);
  const source = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (source.current) source.current.scrollTop = lineRef.current ? Math.max(0, lineRef.current.offsetTop - 48) : 0;
  }, [path, target, markdownPreview]);

  if (!path) return <section className="empty-state" aria-label="File viewer"><IconFile size={26} /><Text size="sm">Select a file to preview it</Text></section>;
  const directory = path.slice(0, path.lastIndexOf("/") + 1);
  const markdown = path.endsWith(".md");
  const content = files[path];
  function begin(line: number) {
    if (!path) return;
    const previous = drafts.find(draft => draft.line === line);
    onDraft({ path, line, text: previous?.text ?? "", saved: false });
  }
  return <section className="file-content" aria-label="File viewer">
    <div className="file-heading" data-element="File identity and source controls">
      <div className="file-identity"><IconFile size={17} /><div className="file-location"><span className="file-name">{fileName(path)}</span>
        {directory && <span className="file-parent">{directory}</span>}</div></div>
      <Group gap={3} wrap="nowrap">
        {markdown && <SegmentedControl size="xs" aria-label="Markdown view" value={markdownPreview ? "preview" : "source"} onChange={value => onMarkdownPreview(value === "preview")} data={[{ label: "Source", value: "source" }, { label: "Preview", value: "preview" }]} />}
        {!markdownPreview && <>
          <ActionIcon size="sm" variant="subtle" color="gray" aria-label="Add comment on first line" onClick={() => begin(1)}><IconMessagePlus size={15} /></ActionIcon>
          <ActionIcon size="sm" variant={wrap ? "light" : "subtle"} color="gray" aria-label="Wrap lines" aria-pressed={wrap} onClick={onWrap}><IconTextWrap size={16} /></ActionIcon>
        </>}
      </Group>
    </div>
    {markdown && markdownPreview ? <div className="markdown-sample">
      {content.trim().split("\n\n").map((paragraph, index) => paragraph.startsWith("#")
        ? <Text key={index} fw={700} size="lg" mb="sm">{paragraph.replace(/^#+ /, "")}</Text>
        : <Text key={index} size="sm" mb="sm" style={{ whiteSpace: "pre-line" }}>{paragraph.replace(/^- /gm, "• ")}</Text>)}
    </div> : <div className="source" ref={source} role="region" aria-label={`Source for ${path}`} data-wrap={wrap}>
      {content.trimEnd().split("\n").map((text, index) => {
        const line = index + 1;
        const linked = target?.path === path && target.line === line;
        const draft = drafts.find(item => item.line === line);
        return <Fragment key={line}>
          <div className="code-row" data-linked={linked} ref={linked ? lineRef : undefined} aria-current={linked ? "location" : undefined}>
            <button type="button" className="line-number" aria-label={`Comment on line ${line}`} onClick={() => begin(line)}><span>{line}</span><IconPlus size={13} /></button>
            <code><SourceText text={text || " "} /></code>
          </div>
          {draft && <div className="comment-card" data-element="Line review draft">
            {draft.saved
              ? <UnstyledButton className="saved-draft" onClick={() => begin(line)} aria-label={`Edit comment on line ${line}`}>{draft.text}</UnstyledButton>
              : <>
                <Textarea aria-label={`Draft on line ${line}`} placeholder="Add a review comment…" autosize value={draft.text} onChange={event => onDraft({ ...draft, text: event.currentTarget.value })} />
                <Group justify="flex-end" gap={4} mt={4}>
                  <ActionIcon variant="subtle" color="gray" aria-label="Discard draft" onClick={() => onRemove(line)}><IconX size={15} /></ActionIcon>
                  <ActionIcon variant="subtle" color="gray" aria-label="Save comment" disabled={!draft.text.trim()} onClick={() => onDraft({ ...draft, saved: true })}><IconCheck size={15} /></ActionIcon>
                </Group>
              </>}
          </div>}
        </Fragment>;
      })}
    </div>}
  </section>;
}
