import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { ActionIcon, Badge, Group, Loader, Paper, Text, Textarea, Tooltip } from '@mantine/core';
import { IconArrowUp, IconChevronDown, IconPaperclip, IconPhoto, IconPlus, IconRefresh, IconX } from '@tabler/icons-react';

type Attachment = { id: string; name: string; url: string; status: 'ready' | 'uploading' | 'error' };
const sample = './sample.svg';
const initial = new URLSearchParams(location.search).get('state') ?? 'ready';
const supported = new Set(['image/png', 'image/jpeg', 'image/webp']);

function AttachmentCard({ item, remove, retry }: { item: Attachment; remove(): void; retry(): void }) {
  return <Paper className={`attachment ${item.status}`} withBorder p={0} radius="md">
    <div className="thumbnail"><img src={item.url} alt={item.name} title={item.name} />{item.status === 'uploading' && <div className="upload-shade" role="status" aria-label="Uploading image"><Loader size="xs" /></div>}{item.status === 'error' && <div className="upload-shade"><Tooltip label="Upload failed. Retry"><ActionIcon variant="filled" color="red" aria-label={`Upload failed. Retry ${item.name}`} onClick={retry}><IconRefresh size={17}/></ActionIcon></Tooltip></div>}</div>
    <ActionIcon className="remove" size="xs" color="gray" variant="filled" aria-label={`Remove ${item.name}`} onClick={remove}><IconX size={12}/></ActionIcon>
  </Paper>;
}

export function AttachmentMockup() {
  const [input, setInput] = useState(initial === 'empty' ? '' : 'The save button is cut off on smaller screens. Can you fix it?');
  const [items, setItems] = useState<Attachment[]>(initial === 'empty' ? [] : [{ id: 'sample', name: 'settings-screenshot.png', url: sample, status: initial === 'error' ? 'error' : initial === 'uploading' ? 'uploading' : 'ready' }]);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState<{ text: string; items: Attachment[] }[]>([]);
  const urls = useRef(new Set<string>());
  const picker = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  useEffect(() => () => { for (const url of urls.current) URL.revokeObjectURL(url); }, []);
  useEffect(() => {
    if (!items.some(item => item.status === 'uploading')) return;
    const timer = window.setTimeout(() => setItems(previous => previous.map(item => item.status === 'uploading' ? { ...item, status: 'ready' } : item)), 1600);
    return () => clearTimeout(timer);
  }, [items]);
  function add(files: File[]) {
    const accepted: Attachment[] = [];
    let issue = '';
    for (const file of files) {
      if (!supported.has(file.type)) { issue = 'Choose a PNG, JPEG or WebP image.'; continue; }
      if (file.size > 5 * 1024 * 1024) { issue = 'Images must be smaller than 5 MB.'; continue; }
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      accepted.push({ id: crypto.randomUUID(), name: file.name || 'clipboard-image.png', url, status: 'uploading' });
    }
    setError(issue);
    setItems(previous => [...previous, ...accepted]);
  }
  function paste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const files = Array.from(event.clipboardData.files);
    if (!files.length) return;
    event.preventDefault();
    add(files);
    const text = event.clipboardData.getData('text/plain');
    if (text) {
      const { selectionStart: start, selectionEnd: end } = event.currentTarget;
      setInput(previous => previous.slice(0, start) + text + previous.slice(end));
    }
  }
  function drop(event: DragEvent) {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    add(Array.from(event.dataTransfer.files));
  }
  const blocked = items.some(item => item.status !== 'ready');
  function send() {
    if (blocked || (!input.trim() && !items.length)) return;
    setSent(previous => [...previous, { text: input, items }]);
    setInput(''); setItems([]);
  }
  return <div className="app-shell">
    <aside className="sidebar"><Group justify="space-between"><Text fw={650}>π chat</Text><IconPlus size={18}/></Group><Text size="xs" c="dimmed" mt={35} mb={12}>Sessions</Text><div className="session selected">Settings layout</div><div className="session">Review navigation</div><div className="session">API error handling</div></aside>
    <main><header><Group gap={10}><Text fw={600}>Settings layout</Text><IconChevronDown size={14}/></Group><Badge size="xs" color="gray" variant="outline">Mockup</Badge></header>
      <div className="conversation"><div className="user-message">Check the settings page on mobile.</div><Text size="sm" lh={1.8}>The settings layout is ready to review. Send a screenshot of anything that needs adjusting.</Text>
        {sent.map((message, i) => <div className="user-message" key={i}>{message.items.length > 0 && <div className="sent-images">{message.items.map(item => <img key={item.id} src={item.url} alt={item.name}/>)}</div>}{message.text}</div>)}
      </div>
      <div className="composer-wrap"><Paper component="form" withBorder radius="lg" p="xs" shadow="md" className={`composer ${dragging ? 'dragging' : ''}`} onSubmit={event => { event.preventDefault(); send(); }} onDragEnter={event => { if (!event.dataTransfer.types.includes('Files')) return; event.preventDefault(); dragDepth.current++; setDragging(true); }} onDragOver={event => { if (event.dataTransfer.types.includes('Files')) event.preventDefault(); }} onDragLeave={() => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setDragging(false); }} onDrop={drop}>
        {dragging && <div className="drop-hint"><IconPhoto size={22}/>Drop images to attach</div>}
        {items.length > 0 && <div className="attachments">{items.map(item => <AttachmentCard key={item.id} item={item} remove={() => setItems(previous => previous.filter(value => value.id !== item.id))} retry={() => setItems(previous => previous.map(value => value.id === item.id ? { ...value, status: 'uploading' } : value))}/>)}</div>}
        <Textarea aria-label="Message Pi" placeholder="Ask Pi anything…" value={input} onChange={event => setInput(event.currentTarget.value)} onPaste={paste} autosize minRows={2} maxRows={8} variant="unstyled" styles={{ input: { padding: '8px 10px' } }} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); send(); } }}/>
        {error && <Text size="xs" c="red.4" px={10} mb={8} role="alert">{error}</Text>}
        <Group justify="space-between" px={5} pb={3}><Group gap={8}><Tooltip label="Attach image"><ActionIcon variant="subtle" color="gray" aria-label="Attach image" onClick={() => picker.current?.click()}><IconPaperclip size={19}/></ActionIcon></Tooltip></Group><Tooltip label={blocked ? 'Resolve uploads before sending' : 'Send message'}><ActionIcon type="submit" aria-label="Send message" radius="xl" disabled={blocked || (!input.trim() && !items.length)} variant="filled"><IconArrowUp size={17}/></ActionIcon></Tooltip></Group>
        <input hidden ref={picker} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={event => { add(Array.from(event.currentTarget.files ?? [])); event.currentTarget.value = ''; }}/>
      </Paper><Group justify="space-between" mt={10} px={12}><Text size="xs" c="dimmed">Claude Sonnet</Text><Text size="xs" c="dimmed">~/projects/web-app</Text></Group></div>
    </main>
  </div>;
}
