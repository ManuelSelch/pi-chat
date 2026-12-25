import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ActionIcon, Alert, Button, Loader, Modal, TextInput } from "@mantine/core";
import {
  IconArrowRight, IconArrowUp, IconChevronRight, IconEye, IconEyeOff, IconFolder,
  IconFolderOff, IconHome, IconRefresh,
} from "@tabler/icons-react";
import { getBreadcrumbs, getFolders, projects, resolveFolder } from "./demo-folders";

const pageSize = 9;

export function ServerFolderMockup({ initialState }: { initialState: string | null }) {
  const initialFolder = initialState === "empty" ? projects + "/sandbox" : projects;
  const [opened, setOpened] = useState(true);
  const [folder, setFolder] = useState(initialFolder);
  const [path, setPath] = useState(initialState === "error" ? "/srv/restricted" : initialFolder);
  const [hidden, setHidden] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [loading, setLoading] = useState(initialState === "loading");
  const [error, setError] = useState(initialState === "error" ? "Permission denied: /srv/restricted" : "");
  const [session, setSession] = useState<string>();
  const connected = initialState !== "offline";
  const crumbs = getBreadcrumbs(folder);
  const parent = crumbs.at(-2)?.path;
  const folders = (getFolders(folder) ?? []).filter(name => hidden || !name.startsWith("."));

  const pane = useRef<HTMLDivElement>(null);
  const [sentinel, setSentinel] = useState<HTMLLIElement | null>(null);
  const hasMore = limit < folders.length;

  useEffect(() => {
    if (!sentinel || !pane.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) setLimit(current => current + pageSize);
    }, { root: pane.current, rootMargin: "0px 0px 40px" });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinel, limit]);

  useLayoutEffect(() => {
    if (pane.current) pane.current.scrollTop = 0;
  }, [folder]);

  function browse(value: string) {
    if (!connected || !value.trim()) return undefined;
    const next = resolveFolder(value, folder);
    setLoading(false);
    if (!getFolders(next)) {
      setError(next === "/srv/restricted" ? `Permission denied: ${next}` : `Folder not found: ${next}`);
      return undefined;
    }
    setPath(next);
    setFolder(next);
    setLimit(pageSize);
    setError("");
    return next;
  }

  function openFolder() {
    if (loading) return;
    const target = browse(path);
    if (!target) return;
    setSession(target);
    setOpened(false);
  }

  function reopen() {
    setFolder(initialFolder);
    setPath(initialFolder);
    setHidden(false);
    setLimit(pageSize);
    setError("");
    setLoading(false);
    setOpened(true);
  }

  return (
    <main className="stage">
      <Button variant="default" leftSection={<IconFolder size={17} />} onClick={reopen}>Open server folder</Button>
      {session && <p className="demo-result" role="status">Demo session: {session}</p>}
      <Modal opened={opened} onClose={() => setOpened(false)} title="Open server folder" size={584} centered
        closeButtonProps={{ "aria-label": "Close" }} transitionProps={{ duration: 0 }}
        overlayProps={{ backgroundOpacity: 0.6 }} classNames={{ header: "picker-header", content: "picker", body: "picker-body" }}>
        <form className="picker-form" onSubmit={event => { event.preventDefault(); browse(path); }}>
          <nav className="folder-nav" aria-label="Folder navigation" data-element="Folder navigation">
            <div className="nav-actions">
              <ActionIcon size={34} variant="subtle" className="nav-action" aria-label="Parent folder" disabled={!connected || !parent} onClick={() => { if (parent) browse(parent); }}><IconArrowUp size={17} /></ActionIcon>
              <ActionIcon size={34} variant="subtle" className="nav-action" aria-label="Home folder" disabled={!connected} onClick={() => browse("~")}><IconHome size={17} /></ActionIcon>
              <ActionIcon size={34} variant="subtle" className="nav-action" aria-label="Refresh folders" disabled={!connected} onClick={() => browse(folder)}><IconRefresh size={17} /></ActionIcon>
            </div>
            <ol className="crumbs" aria-label="Current folder">
              {connected && crumbs.map((crumb, index) => {
                const current = index === crumbs.length - 1;
                return <li key={crumb.path}>
                  {index !== 0 && <IconChevronRight size={13} aria-hidden="true" />}
                  {current ? <span className="crumb-current" aria-current="location">{crumb.name}</span>
                    : <button type="button" className="crumb" onClick={() => browse(crumb.path)}>{crumb.name}</button>}
                </li>;
              })}
            </ol>
            <ActionIcon size={34} variant={hidden ? "light" : "subtle"} className={hidden ? undefined : "nav-action"} aria-label="Show hidden folders"
              aria-pressed={hidden} disabled={!connected} onClick={() => { setHidden(!hidden); setLimit(pageSize); setLoading(false); setError(""); if (pane.current) pane.current.scrollTop = 0; }}>
              {hidden ? <IconEye size={17} /> : <IconEyeOff size={17} />}
            </ActionIcon>
          </nav>
          <div className="path-field" data-element="Server folder path">
            <TextInput classNames={{ input: "path-input" }} aria-label="Server folder path" value={path}
              placeholder="~/projects" disabled={!connected} onChange={event => setPath(event.currentTarget.value)} spellCheck={false} autoComplete="off" />
            <ActionIcon className="go-action" size={29} variant="subtle" type="submit" aria-label="Go to path"
              disabled={!connected || !path.trim()}><IconArrowRight size={17} /></ActionIcon>
          </div>
          {error && <Alert className="browse-error" role="alert" color="red" py={8}>{error}</Alert>}
          <div ref={pane} className="folder-pane" role="group" aria-label="Server subfolders"
            aria-busy={loading} data-element="Folder list">
            {!connected ? <div className="folder-message" role="status">Reconnect to browse server folders.</div>
              : loading ? <div className="folder-message" role="status"><Loader size="xs" /> Loading folders…</div>
              : folders.length === 0 ? <div className="folder-message"><IconFolderOff size={21} />No subfolders</div>
              : <ul className="folder-list">
                {folders.slice(0, limit).map(name => <li key={name}>
                  <button className="folder-row" type="button" onClick={() => browse(name)}>
                    <IconFolder size={18} aria-hidden="true" /><span>{name}</span><IconChevronRight size={15} aria-hidden="true" />
                  </button>
                </li>)}
                {hasMore && <li ref={setSentinel} className="folder-sentinel" aria-hidden="true" />}
              </ul>}
          </div>
          <footer className="picker-footer" data-element="Dialog actions">
            <Button type="button" disabled={!connected || !path.trim() || loading} onClick={openFolder}>Open</Button>
          </footer>
        </form>
      </Modal>
    </main>
  );
}
