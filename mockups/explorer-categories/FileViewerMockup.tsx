import { Fragment, useState } from "react";
import { ActionIcon, Alert, Button, Group, Text, Textarea, UnstyledButton } from "@mantine/core";
import { IconArrowUp, IconArrowsMaximize, IconArrowsMinimize, IconCheck, IconCode, IconFile, IconGitCompare, IconLayoutSidebarRight, IconListTree, IconPencil, IconPlus, IconRefresh, IconTextWrap, IconTrash, IconX } from "@tabler/icons-react";
import { files } from "./data";
import { FileTree, type TreeMode } from "./FileTree";

type Comment = {id:number;path:string;line:number;body:string;excerpt:string};
const initialPath = "src/review/send-review.ts";
const initialState = new URLSearchParams(location.search).get("state");

function SourceText({text}:{text:string}) {
  return <>{text.split(/(\/\/.*|"[^"\n]*"|\b(?:import|from|export|async|await|function|const|return|interface|string|number|type)\b)/g).map((token,index)=><span key={index} className={token.startsWith("//") ? "comment-token" : token.startsWith('"') ? "string-token" : /^(import|from|export|async|await|function|const|return|interface|string|number|type)$/.test(token) ? "keyword-token" : undefined}>{token}</span>)}</>;
}

function CommentCard({comment,editing,onEdit,onSave,onCancel,onDelete}:{comment:Comment;editing:boolean;onEdit():void;onSave(body:string):void;onCancel():void;onDelete():void}) {
  const [body,setBody] = useState(comment.body);
  return <div className="comment-card">{editing ? <div className="comment-editor"><Textarea autoFocus aria-label="Line comment" placeholder="What should change?" autosize minRows={1} value={body} onChange={e=>setBody(e.currentTarget.value)} onKeyDown={e=>{if(e.key==="Escape") {e.stopPropagation();onCancel();} if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {e.preventDefault();if(body.trim()) onSave(body.trim());}}}/><Group gap={2} justify="flex-end"><ActionIcon variant="subtle" color="gray" aria-label="Cancel comment" onClick={onCancel}><IconX size={15}/></ActionIcon><ActionIcon variant="subtle" color="gray" aria-label="Save comment" disabled={!body.trim()} onClick={()=>onSave(body.trim())}><IconCheck size={15}/></ActionIcon></Group></div> : <><Text size="sm" className="comment-body">{comment.body}</Text><Group justify="flex-end" gap={2}><ActionIcon size="sm" variant="subtle" color="gray" aria-label="Edit comment" onClick={onEdit}><IconPencil size={14}/></ActionIcon><ActionIcon size="sm" variant="subtle" color="gray" aria-label="Delete comment" onClick={onDelete}><IconTrash size={14}/></ActionIcon></Group></>}</div>;
}

export function FileViewerMockup() {
  const [path,setPath] = useState(initialState==="empty" ? "" : initialPath);
  const [error,setError] = useState(initialState==="error" ? "This file is no longer available. Choose another file from the tree." : "");
  const [tab,setTab] = useState("files");
  const [opened,setOpened] = useState(true);
  const [expanded,setExpanded] = useState(false);
  const [treeOpen,setTreeOpen] = useState(false);
  const [treeMode,setTreeMode] = useState<TreeMode>(new URLSearchParams(location.search).get("view")==="categories" ? "categories" : "folders");
  const [wrap,setWrap] = useState(true);
  const [stale,setStale] = useState(initialState==="stale");
  const [comments,setComments] = useState<Comment[]>(initialState==="empty" ? [] : [{id:1,path:initialPath,line:11,excerpt:"  await client.prompt(destination, message);",body:"Keep these comments until the message echo confirms delivery."}]);
  const [editor,setEditor] = useState<number|null>(null);
  const [batches,setBatches] = useState<string[]>([]);
  const [draft,setDraft] = useState("");
  const [notice,setNotice] = useState("");
  const saved = comments.filter(c=>c.body);
  function openFile(nextPath:string) {
    setPath(nextPath);setError("");setNotice("");setTreeOpen(false);
  }
  function begin(line:number) {
    if(editor!==null) return;
    const existing=comments.find(c=>c.path===path && c.line===line);
    if(existing) {setEditor(existing.id);return;}
    const id=Date.now();setComments(current=>[...current,{id,path,line,excerpt:files[path].split("\n")[line-1],body:""}]);setEditor(id);
  }
  function cancel() {setComments(current=>current.filter(c=>c.id!==editor || !!c.body));setEditor(null);}
  return <div className="shell" onKeyDown={event=>{if(event.key==="Escape") setTreeOpen(false);}}>
    <header><Group gap="xs"><IconCode size={20}/><Text fw={600} size="sm">Pi Chat</Text><span className="project-label">pi-chat / feat-file-viewer</span></Group><Group gap={4}><span className="preview-label">Mockup</span>{opened && <ActionIcon variant="subtle" color="gray" aria-label={expanded ? "Restore split view" : "Expand side panel"} onClick={()=>setExpanded(!expanded)}>{expanded ? <IconArrowsMinimize size={18}/> : <IconArrowsMaximize size={18}/>}</ActionIcon>}<ActionIcon variant="subtle" color="gray" aria-label="Toggle side panel" onClick={()=>setOpened(!opened)}><IconLayoutSidebarRight size={19}/></ActionIcon></Group></header>
    <div className="workspace" data-panel={opened} data-expanded={expanded && opened}>
      <main className="chat"><div className="transcript"><div className="user-message">Can you check how we send review comments to the agent?</div><div className="assistant-message"><Text size="sm">The sender captures the session before submitting and waits for a matching message echo before clearing drafts.</Text><Text size="sm" mt="md">The relevant code is in <code>src/review/send-review.ts</code>, lines 3–15.</Text></div>{batches.map((text,i)=><div className="user-message batch" key={i}>{text}</div>)}</div><div className="composer"><Textarea aria-label="Message Pi" variant="unstyled" placeholder="Message Pi…" minRows={2} autosize value={draft} onChange={e=>setDraft(e.currentTarget.value)}/><Group justify="space-between"><Text size="xs" c="dimmed">Claude Sonnet</Text><ActionIcon variant="light" color="gray" aria-label="Send mock message" disabled={!draft.trim()} onClick={()=>{setBatches(current=>[...current,draft]);setDraft("");}}><IconArrowUp size={17}/></ActionIcon></Group></div></main>
      {opened && <aside className="viewer" aria-label="Side panel"><nav className="panel-tabs" aria-label="Panel views"><UnstyledButton className={tab==="changes" ? "selected" : ""} onClick={()=>setTab("changes")}><IconGitCompare size={16}/>Changes</UnstyledButton><UnstyledButton className={tab==="files" ? "selected" : ""} onClick={()=>setTab("files")}><IconFile size={16}/>Files</UnstyledButton></nav>
      {tab==="changes" ? <div className="empty-state"><IconGitCompare size={26}/><Text size="sm">Existing Changes viewer</Text><Text size="xs" c="dimmed">Unchanged by this feature.</Text></div> : <>
        <div className="file-workspace" data-tree-open={treeOpen}><UnstyledButton className="explorer-scrim" aria-label="Close file tree" onClick={()=>setTreeOpen(false)}/><FileTree paths={Object.keys(files)} selected={path} mode={treeMode} onModeChange={setTreeMode} onSelect={openFile}/><section className="file-content" aria-label="File viewer">
        {error && <Alert color="red" className="file-alert" withCloseButton onClose={()=>setError("")}>{error}</Alert>}
        {stale && <Alert color="yellow" className="file-alert">File changed. Remove outdated comments and recreate them before sending.</Alert>}
        {path ? <><div className="file-heading"><ActionIcon className="explorer-toggle" variant={treeOpen ? "light" : "subtle"} color="gray" aria-label="Toggle file tree" aria-expanded={treeOpen} onClick={()=>setTreeOpen(!treeOpen)}><IconListTree size={17}/></ActionIcon><div className="file-identity"><IconFile size={18}/><div className="file-location"><span className="file-name">{path.split("/").at(-1)}</span><span className="file-parent">{path.includes("/") ? path.slice(0,path.lastIndexOf("/")) : "Project root"}</span></div></div><Group gap={3} wrap="nowrap"><ActionIcon size="sm" variant={wrap ? "light" : "subtle"} color="gray" aria-label="Wrap lines" aria-pressed={wrap} onClick={()=>setWrap(!wrap)}><IconTextWrap size={16}/></ActionIcon><ActionIcon size="sm" variant="subtle" color="gray" aria-label="Refresh file" onClick={()=>setNotice("File refreshed. No changes.")}><IconRefresh size={15}/></ActionIcon></Group></div>
          <div className="source" role="region" aria-label={`Source for ${path}`} data-wrap={wrap}>{files[path].split("\n").map((line,index)=><Fragment key={`${path}:${index}`}><div className="code-row"><button className="line-number" aria-label={`Add comment on line ${index+1}`} onClick={()=>begin(index+1)}><span>{index+1}</span><IconPlus size={13}/></button><code><SourceText text={line || " "}/></code></div>{comments.filter(c=>c.path===path && c.line===index+1).map(c=><CommentCard key={`${c.id}:${editor===c.id}`} comment={c} editing={editor===c.id} onEdit={()=>{if(editor===null) setEditor(c.id);}} onCancel={cancel} onDelete={()=>{setComments(current=>current.filter(item=>item.id!==c.id));if(editor===c.id) setEditor(null);}} onSave={body=>{setComments(current=>current.map(item=>item.id===c.id ? {...item,body} : item));setEditor(null);}}/>)}</Fragment>)}</div></> : <div className="empty-state"><Button className="explorer-toggle" variant="subtle" color="gray" onClick={()=>setTreeOpen(!treeOpen)}>Browse files</Button><IconFile size={28}/><Text size="sm">Open a file to take a look</Text><Text size="xs" c="dimmed">Choose a file from the tree.</Text></div>}
        </section></div>
        <footer><div><Text size="xs" c="dimmed">{saved.length} {saved.length===1 ? "comment" : "comments"}{new Set(saved.map(c=>c.path)).size>1 ? ` across ${new Set(saved.map(c=>c.path)).size} files` : ""}</Text>{notice && <Text size="xs" role="status" c="dimmed">{notice}</Text>}</div><Button size="xs" variant="light" color="gray" disabled={!saved.length || editor!==null || stale} onClick={()=>{setBatches(current=>[...current,"Please review these file comments.\n\n"+saved.map(c=>c.path+":"+c.line+"\n> "+c.excerpt+"\n"+c.body).join("\n\n")]);setComments([]);setNotice("Comments added to the mock conversation.");}}>Send comments</Button></footer>
      </>}</aside>}
    </div>
  </div>;
}
