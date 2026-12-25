import { useEffect, useRef, useState } from "react";
import { Button, Text } from "@mantine/core";
import { IconArrowUpRight, IconPlus } from "@tabler/icons-react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { WorktreeLauncher } from "@manuelselch/pi-plugin-worktrees/web";
import { kaneoContract, type KaneoTaskDetail, type KaneoWorktree } from "../../contract.js";
import { suggestedWorktreeName } from "../components/CopyWorktreeName.js";

export function TaskWorktree({ host, sessionId, projectId, task }: {
  host: PluginUIHost; sessionId: string; projectId: string; task: KaneoTaskDetail;
}) {
  const [link, setLink] = useState<KaneoWorktree | null>();
  const [launcher, setLauncher] = useState(false);
  const [busy, setBusy] = useState(false);
  const opening = useRef(false);
  const [problem, setProblem] = useState("");
  const [revision, retry] = useState(0);
  const { request } = host;
  const taskId = task.id;
  const seed = (id: string) => host.seedSessionDraft?.(id, [`Work on ${task.ticketId}: ${task.title}`, task.description.trim()].filter(Boolean).join("\n\n"));

  useEffect(() => {
    if (!host.connected) return;
    let live = true;
    void request(async client => {
      if (!client.getState().plugins.plugins.some(plugin => plugin.id === "worktrees" && plugin.status === "active")) return;
      const result = await client.plugin(kaneoContract)["worktree-link"]({ sessionId, projectId, taskId });
      if (!result.ok) throw new Error(result.error.message);
      if (live) setLink(result.value);
    }).catch(error => { if (live) setProblem(error instanceof Error ? error.message : "Could not check the task’s linked worktree."); });
    return () => { live = false; };
  }, [host.connected, request, sessionId, projectId, taskId, revision]);

  async function open() {
    if (!link || opening.current) return;
    opening.current = true;
    setBusy(true);
    setProblem("");
    try {
      const target = await request(async client => {
        const result = await client.plugin(kaneoContract)["worktree-link"]({ sessionId, projectId, taskId });
        if (!result.ok) throw new Error(result.error.message);
        if (!result.value) return null;
        const { projectPath } = result.value;
        const { inventory, catalogue } = client.getState();
        const active = inventory.find(entry => entry.projectPath === projectPath && entry.status !== "closing");
        const project = catalogue.projects.find(entry => entry.path === projectPath);
        const saved = project?.sessions.filter(entry => entry.archivedAt === undefined).toSorted((a, b) => b.modified - a.modified)[0];
        return { projectPath, sessionId: active?.sessionId, path: saved?.path };
      });
      if (!target) { setLink(null); setProblem("The linked worktree is no longer available."); return; }
      if (target.sessionId && host.sessions.some(entry => entry.sessionId === target.sessionId)) host.focusSession(target.sessionId);
      else if (target.path && host.openSavedSession) host.openSavedSession(target.path);
      else seed(await host.createSession(target.projectPath));
    } catch (error) { setProblem(error instanceof Error ? error.message : "Could not open the linked worktree."); }
    finally { opening.current = false; setBusy(false); }
  }

  if (!host.projectPath || !host.connected) return null;
  return <>
    {link !== undefined && <Button size="compact-sm" variant="default" leftSection={link ? <IconArrowUpRight size={16}/> : <IconPlus size={16}/>}
      loading={busy} onClick={() => { if (link) void open(); else { setProblem(""); setLauncher(true); } }}>{link ? "Open worktree" : "Start work"}</Button>}
    {problem && <Text size="xs" c="red" role="alert">{problem} {link === undefined && <Button size="compact-xs" variant="subtle" onClick={() => { setProblem(""); retry(value => value + 1); }}>Retry</Button>}</Text>}
    {launcher && <WorktreeLauncher host={host} task={{ ticket: task.ticketId, title: task.title, branch: suggestedWorktreeName(task.ticketId, task.title), projectPath: host.projectPath }}
      onClose={() => setLauncher(false)} onDone={() => setLauncher(false)} onCheckout={async checkout => {
        const result = await request(client => client.plugin(kaneoContract)["save-worktree-link"]({ sessionId, projectId, taskId, checkout }));
        if (!result.ok) throw new Error(result.error.message);
        setLink(result.value);
      }} onSession={seed}/>}
  </>;
}
