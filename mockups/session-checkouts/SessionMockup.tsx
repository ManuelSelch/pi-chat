import { useEffect, useRef, useState } from 'react';
import { ActionIcon, Button, Drawer, Menu, Modal, Textarea, UnstyledButton } from '@mantine/core';
import { IconArchive, IconArrowUp, IconChevronDown, IconClock, IconDots, IconFolder, IconGitBranch, IconGitMerge, IconHome, IconLayoutSidebar, IconSearch, IconSwitchHorizontal, IconTrash } from '@tabler/icons-react';
import { CheckoutFields, InlineCheckout, checkoutFor, destinationFor, type Destination } from './CheckoutPicker';
import { SessionNavigation, SessionRow, SessionSearch } from './SessionNavigation';
import { missingSession, projectById, sessions, type ProjectId, type Session } from './model';

type Surface = 'new' | 'move' | 'recover' | 'push' | 'merge' | 'remove';
type ChatEvent = { session: string; text: string };
const titles: Record<Surface, string> = { new: 'New session', move: 'Move conversation', recover: 'Choose a checkout', push: 'Push branch', merge: 'Merge worktree', remove: 'Remove checkout' };

export function SessionMockup({ concept, state }: { concept: string | null; state: string | null }) {
  const [inventory, setInventory] = useState(() => state === 'missing' ? [missingSession, ...sessions] : sessions);
  const [selected, setSelected] = useState(state === 'missing' ? 'missing' : state === 'shared' || state === 'move' ? 'retry' : '');
  const [project, setProject] = useState<ProjectId>('pi-chat');
  const [surface, setSurface] = useState<Surface | undefined>(state === 'move' ? 'move' : undefined);
  const [starting, setStarting] = useState(false);
  const [destination, setDestination] = useState<Destination>(() => state === 'move'
    ? { ...destinationFor('pi-chat'), mode: 'new', base: 'fix/login-retry' }
    : destinationFor('pi-chat'));
  const [sidebar, setSidebar] = useState(false);
  const [search, setSearch] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [newPrompt, setNewPrompt] = useState('');
  const [messages, setMessages] = useState<ChatEvent[]>([]);
  const serial = useRef(0);
  const current = starting ? undefined : inventory.find(item => item.id === selected);
  const repo = projectById(current?.project ?? project);
  const showSurface = surface;
  const target = checkoutFor(destination);

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      setSearch(value => !value);
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, []);

  function home() {
    setSelected('');
    setStarting(false);
    setAnnouncement('');
    setSurface(undefined);
    setSidebar(false);
  }
  function select(id: string) {
    const item = inventory.find(entry => entry.id === id);
    if (!item) return;
    if (item.status === 'later') patch(id, { status: 'ready' });
    setSelected(id);
    setProject(item.project);
    setStarting(false);
    setSidebar(false);
    setSearch(false);
    setSurface(undefined);
    setAnnouncement('');
  }
  function patch(id: string, changes: Partial<Session>) {
    setInventory(previous => previous.map(item => item.id === id ? { ...item, ...changes } : item));
  }
  function close() {
    setSurface(undefined);
  }
  function newSession() {
    setDestination(destinationFor(current?.project ?? project, current?.missing ? undefined : current?.checkout));
    setNewPrompt('');
    setSidebar(false);
    setAnnouncement('');
    if (concept === 'dialog' || concept === 'drawer') setSurface('new');
    else setStarting(true);
  }
  function create() {
    if (!target) return;
    const prompt = newPrompt.trim();
    const id = 'new-' + ++serial.current;
    setInventory(previous => [{ id, project: destination.project, checkout: target,
      title: prompt ? prompt.split(/[.!?\n]/)[0].slice(0, 55) || 'New session' : 'New session',
      status: 'ready', prompt }, ...previous]);
    setSelected(id);
    setProject(destination.project);
    setStarting(false);
    setSurface(undefined);
    setNewPrompt('');
    setAnnouncement('');
  }
  function relocate(recover = false) {
    if (!current || !target || current.status === 'running') return;
    patch(current.id, { checkout: target, missing: false });
    setSurface(undefined);
    setAnnouncement(recover ? 'Checkout selected.' : 'Conversation moved. Original checkout unchanged.');
  }
  function openMove(recover = false) {
    if (!current) return;
    const next = destinationFor(current.project);
    setDestination(recover ? next : { ...next, mode: 'new', base: current.checkout });
    setSurface(recover ? 'recover' : 'move');
  }
  function gitAction(kind: 'push' | 'merge' | 'remove') {
    if (!current) return;
    if (kind === 'remove') {
      setInventory(previous => previous.map(item => item.project === current.project && item.checkout === current.checkout ? { ...item, missing: true } : item));
      home();
      setAnnouncement('Checkout removed. Branch and conversations kept.');
    } else {
      setSurface(undefined);
      setAnnouncement(kind === 'push' ? 'Branch pushed (simulated).' : 'Worktree merged (simulated).');
    }
  }
  const peers = current ? inventory.filter(item => item.project === current.project && item.checkout === current.checkout) : [];
  const activePeer = peers.some(item => item.status === 'running');
  const isPrimary = current?.checkout === repo.primary;
  const actionsBlocked = Boolean(current?.status === 'archived' || current?.missing);
  const recent = inventory.filter(item => item.project === project && item.status !== 'archived' && item.status !== 'later').slice(0, 4);

  const setup = <form className="setup" onSubmit={event => { event.preventDefault(); create(); }}>
    <CheckoutFields value={destination} onChange={setDestination}/>
    <Button type="submit" disabled={!target}>Start session</Button>
  </form>;

  return <div className="studio">
    <header className="topbar">
      <div className="header-nav">
        <ActionIcon className="mobile-only" variant="subtle" color="gray" aria-label="Toggle sessions" onClick={() => setSidebar(value => !value)}><IconLayoutSidebar size={19}/></ActionIcon>
        <ActionIcon variant="subtle" color="gray" aria-label="Home" onClick={home}><IconHome size={17}/></ActionIcon>
        <span className="header-divider"/>
        <IconFolder size={15} className="header-folder"/>
        <span className="repo-name">{repo.name}</span>
        <span className="crumb">/</span>
        <strong className="header-title">{starting ? 'New session' : current?.title ?? 'Home'}</strong>
      </div>
      {current && <div className="header-actions">
        <Menu shadow="md" position="bottom-end">
          <Menu.Target><Button className="header-checkout" variant="default" size="compact-sm" disabled={current.missing} leftSection={<IconGitBranch size={15}/>} rightSection={current.missing ? undefined : <IconChevronDown size={13}/>} data-element="Checkout actions">
            {current.checkout}
          </Button></Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>{isPrimary ? 'Primary checkout' : 'Worktree'}</Menu.Label>
            <Menu.Item leftSection={<IconArrowUp size={15}/>} onClick={() => setSurface('push')}>Push branch</Menu.Item>
            {!isPrimary && <>
              <Menu.Item leftSection={<IconGitMerge size={15}/>} onClick={() => setSurface('merge')}>Merge worktree</Menu.Item>
              <Menu.Item color="red" leftSection={<IconTrash size={15}/>} onClick={() => setSurface('remove')}>Remove checkout</Menu.Item>
            </>}
          </Menu.Dropdown>
        </Menu>
        <Menu shadow="md" position="bottom-end">
          <Menu.Target><ActionIcon variant="subtle" color="gray" aria-label="Session actions" data-element="Session actions"><IconDots size={18}/></ActionIcon></Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>Conversation</Menu.Label>
            <Menu.Item disabled={actionsBlocked} leftSection={<IconSwitchHorizontal size={15}/>} onClick={() => openMove()}>Move conversation</Menu.Item>
            <Menu.Item disabled={actionsBlocked || current.status === 'running'} leftSection={<IconClock size={15}/>} onClick={() => { patch(current.id, { status: 'later' }); home(); }}>Later</Menu.Item>
            <Menu.Item disabled={current.status === 'running'} leftSection={<IconArchive size={15}/>} onClick={() => {
              if (current.status === 'archived') patch(current.id, { status: 'ready' });
              else { patch(current.id, { status: 'archived' }); home(); }
            }}>{current.status === 'archived' ? 'Unarchive' : 'Archive'}</Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </div>}
    </header>

    <div className="studio-body">
      {sidebar && <button className="mobile-scrim" aria-label="Close sessions" onClick={() => setSidebar(false)} />}
      <div className={`nav-frame ${sidebar ? 'nav-open' : ''}`}>
        <SessionNavigation sessions={inventory} selected={current?.id} onOpen={select} onNew={newSession} onSearch={() => { setSearch(true); setSidebar(false); }} close={() => setSidebar(false)}/>
      </div>
      <main className="workspace">
        {!current ? <div className="landing">
          <h1>{starting ? 'New session' : 'Lets cook'}</h1>
          {starting ? <form className="composer start-composer" onSubmit={event => { event.preventDefault(); create(); }} data-element="New session composer">
            <Textarea autoFocus autosize minRows={2} maxRows={6} variant="unstyled" placeholder="What are we working on?" aria-label="First message" value={newPrompt} onChange={event => setNewPrompt(event.currentTarget.value)}/>
            <div className="composer-controls"><InlineCheckout value={destination} onChange={setDestination}/><Button size="compact-sm" type="submit" disabled={!target}>Start session</Button></div>
          </form> : <>
            <UnstyledButton className="home-search" onClick={() => setSearch(true)}><IconSearch size={17}/><span>Find a session</span><kbd>⌘ K</kbd></UnstyledButton>
            <section className="home-recent" data-element="Recent sessions">
              <div className="recent-header"><h2>Recent sessions</h2><span>{repo.name}</span></div>
              {recent.map(item => <SessionRow key={item.id} session={item} onOpen={() => select(item.id)}/>)}
            </section>
          </>}
          {announcement && <p className="notice" role="status">{announcement}</p>}
        </div> : <>
          <div className="transcript-scroll">
            <article className="transcript">
              {current.missing && <div className="unavailable" data-element="Missing checkout recovery">
                <div><strong>Checkout unavailable</strong><p>Read the conversation here. Choose a checkout before continuing.</p></div>
                <Button size="compact-sm" variant="default" onClick={() => openMove(true)}>Choose checkout</Button>
              </div>}
              {announcement && <p className="notice" role="status">{announcement}</p>}
              {current.prompt && <p className="user-message">{current.prompt}</p>}
              {current.reply && <div className="reply"><span className="reply-author">Pi</span><p>{current.reply}</p></div>}
              {messages.filter(message => message.session === current.id).map((message, index) => <p className="user-message" key={index}>{message.text}</p>)}
              {!current.prompt && !messages.some(message => message.session === current.id) && <h1 className="blank-title">{current.title}</h1>}
            </article>
          </div>
          <form className="composer session-composer" onSubmit={event => {
            event.preventDefault();
            const text = current.draft?.trim();
            if (!text || actionsBlocked) return;
            if (current.title === 'New session') patch(current.id, { title: text.slice(0, 55), draft: '' });
            else patch(current.id, { draft: '' });
            setMessages(previous => [...previous, { session: current.id, text }]);
          }}>
            <Textarea variant="unstyled" autosize minRows={2} maxRows={6} aria-label="Message" placeholder={current.missing ? 'Choose a checkout to continue' : current.status === 'archived' ? 'Unarchive to continue' : 'Message Pi'} value={current.draft ?? ''} disabled={actionsBlocked} onChange={event => patch(current.id, { draft: event.currentTarget.value })}/>
            <div className="composer-controls"><span className="composer-meta"><IconGitBranch size={14}/>{current.checkout}</span>
              <ActionIcon type="submit" aria-label="Send message" disabled={actionsBlocked || !current.draft?.trim()}><IconArrowUp size={17}/></ActionIcon>
            </div>
          </form>
        </>}
      </main>
    </div>

    {search && <SessionSearch sessions={inventory} project={project} close={() => setSearch(false)} onOpen={select}/>}
    {showSurface === 'new' && (concept === 'drawer'
      ? <Drawer opened onClose={close} position="right" size="min(430px, 100vw)" title="New session">{setup}</Drawer>
      : <Modal opened onClose={close} centered title="New session">{setup}</Modal>)}
    {(showSurface === 'move' || showSurface === 'recover') && current && <Modal opened onClose={close} centered title={titles[showSurface]}>
      <form className="setup" onSubmit={event => { event.preventDefault(); relocate(showSurface === 'recover'); }}>
        <CheckoutFields fixedProject newOnly={showSurface === 'move'} value={destination} onChange={setDestination}/>
        {showSurface === 'move' && <p className="muted-copy">Conversation and draft move; uncommitted changes stay here.</p>}
        {current.status === 'running' && <p className="muted-copy">Wait for this session to finish before moving it.</p>}
        <Button type="submit" disabled={!target || current.status === 'running'}>{showSurface === 'move' ? 'Move conversation' : 'Continue here'}</Button>
      </form>
    </Modal>}
    {(showSurface === 'push' || showSurface === 'merge' || showSurface === 'remove') && current && <Modal opened onClose={close} centered title={titles[showSurface]}>
      <div className="setup">
        <div className="checkout-context"><IconGitBranch size={15}/>{current.checkout}{showSurface === 'merge' ? ' → ' + repo.primary : showSurface === 'push' ? ' → origin' : ''}</div>
        {showSurface === 'remove' && <p className="muted-copy">The checkout is removed. Its branch and saved conversations are kept.</p>}
        {activePeer && showSurface !== 'push' && <p className="muted-copy">A session is still running in this checkout.</p>}
        <Button disabled={activePeer && showSurface !== 'push'} color={showSurface === 'remove' ? 'red' : undefined} onClick={() => gitAction(showSurface)}>{titles[showSurface]}</Button>
      </div>
    </Modal>}
  </div>;
}
