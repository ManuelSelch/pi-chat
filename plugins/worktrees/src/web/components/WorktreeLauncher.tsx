import { useEffect, useRef, useState } from "react";
import { ActionIcon, Alert, Button, Group, Loader, Modal, Stack, Text, TextInput, UnstyledButton } from "@mantine/core";
import { IconArrowLeft, IconArrowRight, IconChevronRight, IconFolder, IconGitBranch } from "@tabler/icons-react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { worktreesContract, type WorktreeLaunchContext } from "../../contract.js";
import { LaunchPicker, type LaunchChoice } from "./LaunchPicker.js";

interface TaskContext { ticket: string; title: string; branch: string; projectPath: string }
interface Repository extends LaunchChoice { modified: number }
const nameOf = (ref: string) => ref.replace(/^refs\/(heads|remotes)\//, "");
const refChoice = (value: string): LaunchChoice => ({ value, label: nameOf(value) });

export function WorktreeLauncher({ host, task, initialProjectPath, fromSearch, onClose, onCheckout, onSession, onDone }: {
  host: PluginUIHost; task?: TaskContext; initialProjectPath?: string; fromSearch?: boolean; onClose(): void; onDone(): void;
  onCheckout?(value: { projectPath: string; branch: string }): Promise<void>;
  onSession?(id: string): void;
}) {
  const [repos, setRepos] = useState<Repository[]>();
  const [repoPath, setRepo] = useState(task?.projectPath ?? "");
  const [context, setContext] = useState<{ path: string; refs: WorktreeLaunchContext }>();
  const [base, setBase] = useState("");
  const [branch, setBranch] = useState(task?.branch ?? "");
  const [picker, setPicker] = useState<"repositories" | "branches">();
  const [problem, setProblem] = useState("");
  const [loadError, setLoadError] = useState("");
  const [revision, retryLoad] = useState(0);
  const [checkout, setCheckout] = useState<{ projectPath: string; branch: string }>();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(false);
  const trigger = useRef(document.activeElement instanceof HTMLElement ? document.activeElement : null);
  const request = host.request;
  const originalProject = useRef(initialProjectPath ?? host.projectPath);
  const refs = context?.path === repoPath ? context.refs : undefined;
  const name = branch.trim();
  const branchError = refs?.local.includes(`refs/heads/${name}`) ? "This branch already exists." : undefined;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function close() {
    onClose();
    if (!fromSearch) requestAnimationFrame(() => { if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true }); });
  }

  useEffect(() => {
    if (task || repos) return;
    let live = true;
    void request(async client => {
      const projects = client.getState().catalogue.projects;
      const distinct = new Map<string, Repository>();
      for (const project of projects) {
        if (!project.exists || !project.repositoryPath) continue;
        const path = project.repositoryPath;
        const old = distinct.get(path);
        if (!old || old.modified < project.modified) distinct.set(path, { value: path, label: project.repositoryName ?? project.name, detail: path, modified: project.modified });
      }
      const previous = originalProject.current ?? projects.find(project => project.exists && project.quickChats)?.path;
      let chosen = projects.find(project => project.path === previous && project.exists)?.repositoryPath;
      if (previous && !chosen) {
        const result = await client.plugin(worktreesContract)["launch-context"]({ projectPath: previous }).catch(() => undefined);
        if (result?.ok) {
          const { repositoryPath, repositoryName } = result.value;
          chosen = repositoryPath;
          distinct.set(repositoryPath, { value: repositoryPath, label: repositoryName, detail: repositoryPath, modified: Date.now() });
        }
      }
      const sorted = [...distinct.values()].sort((a, b) => b.modified - a.modified);
      return { sorted, chosen: chosen ?? sorted[0]?.value };
    }).then(({ sorted, chosen }) => {
      if (!live) return;
      setRepos(sorted);
      if (chosen) setRepo(chosen);
    }, () => { if (live) setLoadError("Could not load repositories."); });
    return () => { live = false; };
  }, [request, revision, task, repos]);

  useEffect(() => {
    if (!repoPath) return;
    let live = true;
    void request(client => client.plugin(worktreesContract)["launch-context"]({ projectPath: repoPath })).then(result => {
      if (!live) return;
      if (!result.ok) { setLoadError(result.error.message); return; }
      setBase(result.value.defaultBase);
      setContext({ path: repoPath, refs: result.value });
    }, () => { if (live) setLoadError("Could not load branches."); });
    return () => { live = false; };
  }, [repoPath, request, revision]);

  async function submit() {
    if (!host.connected || pending.current || (!checkout && (!refs || !name || !base || branchError))) return;
    pending.current = true;
    setBusy(true);
    setProblem("");
    try {
      let target = checkout;
      if (!target) {
        const result = await request(client => client.plugin(worktreesContract)["add-checkout"]({ projectPath: repoPath, branch: name, base }));
        if (!mounted.current) return;
        if (!result.ok) { setProblem(result.error.message); return; }
        target = { projectPath: result.value.projectPath, branch: name };
        setCheckout(target);
      }
      await onCheckout?.(target);
      if (!mounted.current) return;
      const id = await host.createSession(target.projectPath);
      onSession?.(id);
      onDone();
      requestAnimationFrame(() => host.focusComposer());
    } catch (error) {
      if (mounted.current) setProblem(error instanceof Error ? error.message : "Could not open the worktree session.");
    } finally { pending.current = false; if (mounted.current) setBusy(false); }
  }

  const title = picker === "repositories" ? "Choose repository" : picker === "branches" ? "Choose base branch" : "New worktree";
  const available = !!repoPath && !refs && !loadError || !task && !repos && !loadError;
  const recent = repos?.slice(0, 3) ?? [];
  return <Modal.Root opened size="md" returnFocus={false} closeOnClickOutside={!busy} closeOnEscape={!busy}
    onClose={() => { if (picker) setPicker(undefined); else close(); }}>
    <Modal.Overlay/><Modal.Content>
    <Modal.Header><Group gap="xs">
      {(picker || fromSearch) && <ActionIcon size={26} variant="subtle" color="gray" aria-label={picker ? "Back to new worktree" : "Back to Quick Switcher"} disabled={busy}
        onClick={() => { if (picker) setPicker(undefined); else close(); }}><IconArrowLeft size={17}/></ActionIcon>}
      <Modal.Title>{title}</Modal.Title>
    </Group>{!picker && !fromSearch && !busy && <Modal.CloseButton/>}</Modal.Header>
    <Modal.Body>
    {picker === "repositories" ? <LaunchPicker key={picker} kind={picker} current={repoPath} groups={[
      { label: "Recent", choices: recent }, { label: "All other repositories", choices: [...(repos ?? []).slice(3)].sort((a, b) => a.label.localeCompare(b.label)) },
    ]} onChoose={value => { if (value !== repoPath) { setRepo(value); setLoadError(""); setProblem(""); setContext(undefined); } setPicker(undefined); }}/>
      : picker === "branches" && refs ? <LaunchPicker key={picker} kind={picker} current={base} groups={[
        { label: "Default", choices: refs.defaultBase ? [refChoice(refs.defaultBase)] : [] },
        { label: "Local branches", choices: refs.local.filter(ref => ref !== refs.defaultBase).map(refChoice) },
        { label: "Remote branches", choices: refs.remote.filter(ref => ref !== refs.defaultBase).map(refChoice) },
      ]} onChoose={value => { setBase(value); setPicker(undefined); }}/>
        : <form onSubmit={event => { event.preventDefault(); void submit(); }}><Stack gap="sm">
          {task && <div className="rounded border border-[var(--mantine-color-default-border)] p-2"><Text size="xs" c="dimmed">{task.ticket}</Text><Text size="sm">{task.title}</Text></div>}
          {task ? <Text size="sm">{refs?.repositoryName ?? "Repository"}</Text> : <Stack gap={4}><Text size="sm">Repository</Text>
            <Button justify="space-between" variant="default" leftSection={<IconFolder size={16}/>} rightSection={<IconChevronRight size={15}/>}
              aria-label="Choose repository" disabled={busy || !!checkout || !repos?.length} onClick={() => setPicker("repositories")}>{repos?.find(repo => repo.value === repoPath)?.label ?? "Choose repository"}</Button></Stack>}
          <TextInput autoFocus data-autofocus label="Branch name" leftSection={<IconGitBranch size={16}/>} value={branch} disabled={busy || !!checkout}
            onChange={event => { setBranch(event.currentTarget.value); setProblem(""); }} error={branchError}/>
          {available && <Group gap="xs" role="status"><Loader size="xs"/><Text size="xs" c="dimmed">Loading repository…</Text></Group>}
          {refs && <UnstyledButton type="button" className="self-start rounded p-1 hover:bg-[var(--mantine-color-default-hover)]" disabled={busy || !!checkout || !base} onClick={() => setPicker("branches")}>
            <Group gap={6}><Text size="xs" c="dimmed">Base branch</Text><Text size="xs" ff="monospace">{nameOf(base) || "None"}</Text><IconChevronRight size={14}/></Group></UnstyledButton>}
          {!task && repos?.length === 0 && <Text size="sm" c="dimmed">No Git repositories yet. Open a repository folder in Pi Chat first.</Text>}
          {refs && !base && <Text size="sm" c="dimmed">This repository has no base branches.</Text>}
          {loadError && <Group gap="xs"><Text size="sm" c="red" role="alert">{loadError}</Text><Button size="compact-xs" variant="subtle" onClick={() => { setLoadError(""); retryLoad(value => value + 1); }}>Retry</Button></Group>}
          {problem && <Alert color="red" role="alert" p="xs">{problem}</Alert>}
          <Group justify="flex-end" gap="xs"><Button variant="subtle" color="gray" disabled={busy} onClick={close}>Cancel</Button>
            <Button type="submit" variant="default" rightSection={<IconArrowRight size={16}/>} loading={busy} disabled={!host.connected || (!checkout && (!refs || !base || !name || !!branchError))}>{checkout ? "Retry opening" : "Create & open"}</Button></Group>
        </Stack></form>}
    </Modal.Body></Modal.Content>
  </Modal.Root>;
}
