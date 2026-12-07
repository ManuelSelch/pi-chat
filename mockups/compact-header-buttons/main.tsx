import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ActionIcon, Button, MantineProvider, createTheme } from "@mantine/core";
import { IconArchive, IconChevronRight, IconClockPause, IconLayoutSidebar, IconLayoutSidebarRight, IconX } from "@tabler/icons-react";
import { Agentation } from "agentation";
import "@mantine/core/styles.css";
import "./styles.css";

function CompactHeaderMockup() {
  const state = new URLSearchParams(location.search).get("state") || "ready";
  const [selected, setSelected] = useState(state !== "empty");
  const [sidebar, setSidebar] = useState(false);
  const [panel, setPanel] = useState(false);
  const [notice, setNotice] = useState("");
  const mutable = selected && state === "ready";
  const status = state === "working" ? "Working" : state === "blocked" ? "Needs you" : "Ready";
  function act(message: string) { setNotice(message); setSelected(false); }
  return <div className="workspace">
    <header>
      <ActionIcon size={28} variant="subtle" color="gray" aria-label="Sessions" aria-expanded={sidebar} onClick={() => setSidebar(!sidebar)}><IconLayoutSidebar size={18}/></ActionIcon>
      <div className="breadcrumb">{selected ? <><span>pi-chat</span><IconChevronRight size={12}/><strong>feat-compact-header-buttons</strong></> : <strong>No session open</strong>}</div>
      <div className="controls">
        {selected && <span role="img" aria-label={status} className={`status ${state}`}/>}
        {mutable && <>
          <ActionIcon size={28} variant="subtle" color="gray" aria-label="Move current session to Later" onClick={() => act("Moved to Later")}><IconClockPause size={18}/></ActionIcon>
          <ActionIcon size={28} variant="subtle" color="gray" aria-label="Archive current session" onClick={() => act("Archived")}><IconArchive size={18}/></ActionIcon>
        </>}
        {selected && <ActionIcon size={28} variant="subtle" color="gray" aria-label="Close current session view" onClick={() => act("Session view closed")}><IconX size={18}/></ActionIcon>}
        <ActionIcon size={28} variant={panel ? "light" : "subtle"} color="gray" aria-label="Toggle side panel" aria-expanded={panel} onClick={() => setPanel(!panel)}><IconLayoutSidebarRight size={18}/></ActionIcon>
      </div>
    </header>
    <div className="body">
      {sidebar && <aside><Button variant="subtle" color="gray" fullWidth onClick={() => {setSelected(true);setNotice("");}}>Compact header buttons</Button></aside>}
      <main>
        {selected ? <div className="transcript"><div className="user-message">Make the top-right controls more compact.</div><p>The status stays visible. Only available session actions appear.</p></div> : <div className="empty"><p>{notice || "No session open"}</p>{state !== "disabled" && <Button variant="default" onClick={() => {setSelected(true);setNotice("");}}>New session</Button>}</div>}
        {selected && <div className="composer"><textarea aria-label="Message" placeholder="Message Pi…"/><small>Claude Sonnet 4.6</small></div>}
      </main>
      {panel && <section className="side-panel">Files</section>}
    </div>
  </div>;
}
const theme = createTheme({primaryColor:"gray",defaultRadius:"sm",fontFamily:'-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'});
createRoot(document.getElementById("root")!).render(<MantineProvider theme={theme} forceColorScheme="dark"><CompactHeaderMockup/>{import.meta.env.DEV && <Agentation/>}</MantineProvider>);
