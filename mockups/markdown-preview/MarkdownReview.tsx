import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ActionIcon, Button, SegmentedControl, Select, Textarea, UnstyledButton } from '@mantine/core';
import { IconChevronDown, IconFileText, IconGitBranch, IconGitCompare, IconPlus, IconX } from '@tabler/icons-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { diffLines, files, type ReviewFile } from './data';

let diagramNumber = 0;
function MermaidDiagram({ source }: { source: string }) {
  const element = useRef<HTMLDivElement>(null);
  const id = useId().replace(/:/g, '');
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setError(false);
    if (element.current) element.current.textContent = 'Rendering diagram…';
    void (async () => {
      try {
        const { default: mermaid } = await import('mermaid');
        mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'dark', fontFamily: 'system-ui', suppressErrorRendering: true });
        const { svg } = await mermaid.render(`diagram-${id}-${++diagramNumber}`, source);
        if (active && element.current) element.current.innerHTML = svg;
      } catch {
        if (active) setError(true);
      }
    })();
    return () => { active = false; };
  }, [source, id]);
  if (error) return <div className="diagram-error"><p role="alert">Could not render Mermaid diagram.</p><pre><code>{source}</code></pre></div>;
  return <div className="diagram" ref={element} role="img" aria-label="Review workflow diagram" />;
}

function DocumentPreview({ content }: { content: string }) {
  return <article className="prose"><ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[[rehypeHighlight, { ignoreMissing: true, plainText: ['mermaid'] }]]} components={{
    pre: ({ children }) => <div className="code-block">{children}</div>,
    code: ({ className, children }) => className?.includes('language-mermaid')
      ? <MermaidDiagram source={String(children).trimEnd()} />
      : className ? <pre><code className={className}>{children}</code></pre> : <code>{children}</code>,
  }}>{content}</ReactMarkdown></article>;
}

function SourceDiff({ file, draft, setDraft, comment, setComment }: {
  file: ReviewFile; draft: string | null; setDraft(value: string | null): void;
  comment: string; setComment(value: string): void;
}) {
  const lines = useMemo(() => diffLines(file), [file]);
  return <div className="source-diff" aria-label={`Diff for ${file.path}`}>
    <div className="hunk">@@ {file.before ? 'before' : 'new file'} → {file.after ? 'after' : 'deleted file'} @@</div>
    {lines.map((line, index) => <div className={`diff-line ${line.kind}`} key={index}>
      <span className="line-number">{line.old}</span><span className="line-number">{line.next}</span>
      <span className="line-sign">{line.kind === 'add' ? '+' : line.kind === 'remove' ? '−' : ''}</span>
      <code>{line.text || ' '}</code>
    </div>)}
    <div className="comment-area">
      {comment && <div className="saved-comment"><span>You</span><p>{comment}</p><ActionIcon variant="subtle" color="gray" aria-label="Remove comment" onClick={() => setComment('')}><IconX size={14}/></ActionIcon></div>}
      {draft !== null ? <div className="comment-editor"><Textarea aria-label="Review comment" placeholder="Leave feedback on this file…" value={draft} onChange={event => setDraft(event.currentTarget.value)} autosize minRows={2}/><div><Button size="xs" variant="default" onClick={() => setDraft(null)}>Cancel</Button><Button size="xs" disabled={!draft.trim()} onClick={() => { setComment(draft); setDraft(null); }}>Save comment</Button></div></div>
        : <Button size="xs" variant="subtle" color="gray" leftSection={<IconPlus size={13}/>} onClick={() => setDraft('')}>Comment</Button>}
    </div>
  </div>;
}

export function MarkdownReview() {
  const params = new URLSearchParams(location.search);
  const initialFile = params.get('state') === 'added' ? 1 : params.get('state') === 'deleted' ? 2 : 0;
  const [selected, setSelected] = useState(initialFile);
  const [mode, setMode] = useState(params.get('mode') === 'diff' ? 'diff' : 'preview');
  const [side, setSide] = useState(params.get('side') === 'before' ? 'before' : 'after');
  const [drafts, setDrafts] = useState<Record<string, string | null>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const file = files[selected]!;
  const lines = diffLines(file);
  const content = side === 'before' ? file.before : file.after;
  const invalid = params.get('state') === 'error';
  const selectedContent = invalid && content !== null ? `${content}\n\n\`\`\`mermaid\nflowchart LR\n  A[Unclosed\n\`\`\`` : content;
  const count = Object.values(comments).filter(Boolean).length;
  return <div className="app-shell">
    <header className="app-header"><div className="brand">pi <span>/</span> pi-chat</div><span className="mock-badge">Mockup</span></header>
    <div className="plugin-tabs"><span><IconFileText size={15}/>Files</span><span className="active"><IconGitCompare size={15}/>Changes</span></div>
    <div className="comparison"><div className="comparison-name"><IconGitBranch size={16}/><span>Uncommitted changes</span><IconChevronDown size={13}/></div><span className="comparison-base">against HEAD</span><span className="file-count">3 files</span></div>
    <div className="workspace">
      <aside className="file-list" aria-label="Changed files"><div className="tree-heading">docs</div>{files.map((item, index) => <UnstyledButton key={item.path} className="file-row" data-active={index === selected} aria-current={index === selected ? 'page' : undefined} onClick={() => setSelected(index)}><IconFileText size={15}/><span>{item.path.split('/').pop()}</span><small className={`status-${item.status}`}>{item.status}</small></UnstyledButton>)}</aside>
      <main className="viewer">
        <div className="mobile-file-picker"><Select aria-label="Changed file" value={String(selected)} onChange={value => setSelected(Number(value))} data={files.map((item, index) => ({ value: String(index), label: item.path }))}/></div>
        <header className="file-header"><div className="file-identity"><IconFileText size={18}/><div><strong>{file.path.split('/').pop()}</strong><small>docs/</small></div></div><div className="change-count"><span>+{lines.filter(line => line.kind === 'add').length}</span><span>−{lines.filter(line => line.kind === 'remove').length}</span></div><SegmentedControl aria-label="Rendering mode" size="xs" value={mode} onChange={setMode} data={[{ value: 'diff', label: 'Diff' }, { value: 'preview', label: 'Preview' }]}/></header>
        {mode === 'preview' && <div className="preview-toolbar"><SegmentedControl aria-label="Document revision" size="xs" value={side} onChange={setSide} data={[{ value: 'before', label: 'Before' }, { value: 'after', label: 'After' }]}/><span>Complete document</span></div>}
        <div className="content-scroll" key={`${file.path}-${mode}-${side}`}>
          {mode === 'diff' ? <SourceDiff file={file} draft={drafts[file.path] ?? null} setDraft={value => setDrafts(current => ({ ...current, [file.path]: value }))} comment={comments[file.path] ?? ''} setComment={value => setComments(current => ({ ...current, [file.path]: value }))}/>
            : selectedContent === null ? <div className="empty-revision"><IconFileText size={28}/><p>{side === 'before' ? 'File did not exist before this change.' : 'File deleted in this change.'}</p><Button variant="default" size="xs" onClick={() => setSide(side === 'before' ? 'after' : 'before')}>View {side === 'before' ? 'After' : 'Before'}</Button></div>
              : <DocumentPreview content={selectedContent}/>}
        </div>
      </main>
    </div>
    <footer><span>{count ? `${count} local comment${count === 1 ? '' : 's'}` : 'No review comments'}{mode === 'preview' && <span className="footer-hint">Add comments in Diff</span>}</span><Button variant="default" size="xs" disabled>Send review</Button></footer>
  </div>;
}
