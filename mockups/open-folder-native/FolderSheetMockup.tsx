import { useState } from "react";
import { ActionIcon, Button, Modal, Text } from "@mantine/core";
import { IconChevronLeft, IconChevronRight, IconDeviceDesktop, IconFolder, IconFolderOpen, IconHome, IconSearch } from "@tabler/icons-react";

const home = "/Users/demo";
const tree: Record<string, string[]> = {
  [home]: ["Desktop", "Documents", "Projects"],
  [home + "/Desktop"]: [],
  [home + "/Documents"]: [],
  [home + "/Projects"]: ["design-system", "pi-chat", "sandbox"],
  [home + "/Projects/design-system"]: ["components", "tokens"],
  [home + "/Projects/pi-chat"]: ["docs", "packages", "plugins"],
  [home + "/Projects/sandbox"]: [],
};
const places = [
  { label: "Home", path: home, Icon: IconHome },
  { label: "Desktop", path: home + "/Desktop", Icon: IconDeviceDesktop },
  { label: "Documents", path: home + "/Documents", Icon: IconFolder },
  { label: "Projects", path: home + "/Projects", Icon: IconFolder },
];
const nameOf = (path: string) => path.split("/").at(-1) ?? path;

export function FolderSheetMockup() {
  const [opened, setOpened] = useState(true);
  const [location, setLocation] = useState(home + "/Projects");
  const [selected, setSelected] = useState<string>();
  const [project, setProject] = useState<string>();
  const parent = location.slice(0, location.lastIndexOf("/"));
  const go = (path: string) => { setLocation(path); setSelected(undefined); };
  const cancel = () => { setSelected(undefined); setOpened(false); };

  return (
    <main className="desktop-stage">
      <div className="workspace-window" data-element="Pi Chat window">
        <div className="titlebar" aria-hidden="true"><i /><i /><i /></div>
        <div className="workspace-home">
          <Text fw={650} size="lg">Pi Chat</Text>
          <div className="workspace-search"><IconSearch size={16} /> Search sessions and projects</div>
          <Button variant="default" leftSection={<IconFolderOpen size={16} />} onClick={() => setOpened(true)}>Open folder…</Button>
          {project && <Text size="sm" role="status">Selected {nameOf(project)}</Text>}
        </div>
        <Modal.Root opened={opened} onClose={cancel} size={660} classNames={{ inner: "sheet-inner", content: "folder-sheet" }}
          transitionProps={{ duration: 0 }} aria-label="Open folder">
          <Modal.Overlay className="window-overlay" />
          <Modal.Content aria-label="Open folder" data-element="macOS folder sheet">
            <Modal.Body className="sheet-body">
              <div className="sheet-toolbar">
                <ActionIcon aria-label="Enclosing folder" variant="default" disabled={location === home} onClick={() => go(parent)}><IconChevronLeft size={17} /></ActionIcon>
                <span className="sheet-location"><IconFolder size={17} />{nameOf(location)}</span>
              </div>
              <div className="sheet-browser">
                <nav aria-label="Favorites" className="sheet-sidebar">
                  <div className="sidebar-heading">Favorites</div>
                  {places.map(({ label, path, Icon }) => (
                    <Button key={path} variant="subtle" className="place" data-current={location === path} aria-current={location === path ? "location" : undefined}
                      leftSection={<Icon size={16} />} onClick={() => go(path)}>{label}</Button>
                  ))}
                </nav>
                <ul className="folder-list" aria-label="Folders" data-element="Folder list">
                  {(tree[location] ?? []).map(name => {
                    const path = location + "/" + name;
                    return <li key={path}>
                      <Button variant="subtle" className="folder-row" aria-pressed={selected === path}
                        leftSection={<IconFolder size={18} />} rightSection={<IconChevronRight size={14} />}
                        onClick={() => setSelected(path)} onDoubleClick={() => go(path)}
                        onKeyDown={event => {
                          if (event.key !== "ArrowRight") return;
                          event.preventDefault();
                          go(path);
                        }}>{name}</Button>
                    </li>;
                  })}
                </ul>
              </div>
              <footer className="sheet-footer">
                <span className="sheet-path">{(selected ?? location).replace(home, "~")}</span>
                <Button variant="default" size="compact-sm" onClick={cancel}>Cancel</Button>
                <Button size="compact-sm" onClick={() => { setProject(selected ?? location); cancel(); }}>Open</Button>
              </footer>
            </Modal.Body>
          </Modal.Content>
        </Modal.Root>
      </div>
    </main>
  );
}
