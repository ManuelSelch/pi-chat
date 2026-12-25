import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { PluginUIHost, PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { kaneoContract, type KaneoMapping, type KaneoResult, type KaneoStatusOption, type KaneoTask, type KaneoTaskDetail } from "../../contract.js";
import { RequestScope } from "./request-scope.js";
import { nextStatuses } from "./next-status.js";

const defaultCollapsed = ["Backlog", "Done"];

export interface Failure { code: string; message: string }
export interface Choice { id: string; name: string }
const Context = createContext<ReturnType<typeof useKaneoState> | null>(null);

function value<T>(result: KaneoResult<T>): T {
  if (!result.ok) throw result.error;
  return result.value;
}
function failure(error: unknown): Failure {
  if (typeof error === "object" && error !== null && "code" in error && "message" in error)
    return { code: String(error.code), message: String(error.message) };
  return { code: "unavailable", message: error instanceof Error ? error.message : "Kaneo is unavailable. Try again." };
}

function useKaneoState(host: PluginUIHost, sessionId: string | null) {
  const hostRef = useRef(host);
  hostRef.current = host;
  const scope = useRef(new RequestScope());
  const [mapping, setMapping] = useState<KaneoMapping | null>(null);
  const [repository, setRepository] = useState("");
  const [tasks, setTasks] = useState<KaneoTask[]>([]);
  const [statuses, setStatuses] = useState<KaneoStatusOption[]>([]);
  const changing = useRef(false);
  const [changingTaskId, setChangingTaskId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<{ taskId: string; message: string } | null>(null);
  const [loading, setLoading] = useState(!!sessionId);
  const [readError, setReadError] = useState<Failure | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<KaneoTaskDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<Failure | null>(null);
  const [tab, setTab] = useState<string | null>("details");
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<string[]>(defaultCollapsed);
  const [searchCollapsed, setSearchCollapsed] = useState<string[]>([]);
  const [dialog, setDialog] = useState(false);
  const [workspaces, setWorkspaces] = useState<Choice[]>([]);
  const [projects, setProjects] = useState<Choice[]>([]);
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [choicesLoading, setChoicesLoading] = useState(false);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [settingsError, setSettingsError] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);

  // The provider (not the panel) owns lifetime. A session key replaces all visible
  // state synchronously; cleanup invalidates every old async continuation, saves too.
  useLayoutEffect(() => {
    scope.current = new RequestScope();
    return () => scope.current.dispose();
  }, []);

  const clearDetail = useCallback(() => {
    scope.current.begin("detail");
    setSelectedId(null);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(false);
    setTab("details");
  }, []);

  const readTasks = useCallback(async (current: () => boolean, fresh: boolean) => {
    if (!sessionId) return;
    try {
      const result = value(await hostRef.current.request(client => client.plugin(kaneoContract).tasks({ sessionId, fresh })));
      if (!current()) return;
      setMapping(result.mapping);
      setTasks(result.tasks);
      setStatuses(result.statuses);
    } catch (error) {
      if (current()) setReadError(failure(error));
    } finally {
      if (current()) setLoading(false);
    }
  }, [sessionId]);

  const load = useCallback(async (fresh: boolean) => {
    if (!sessionId || changing.current) return;
    const current = scope.current.begin("data");
    clearDetail();
    setTasks([]);
    setStatuses([]);
    setStatusError(null);
    setLoading(true);
    setReadError(null);
    try {
      const context = value(await hostRef.current.request(client => client.plugin(kaneoContract).context({ sessionId, fresh })));
      if (!current()) return;
      setRepository(context.repository);
      setMapping(context.mapping);
      if (context.mapping) await readTasks(current, fresh);
      else setLoading(false);
    } catch (error) {
      if (current()) { setReadError(failure(error)); setLoading(false); }
    }
  }, [sessionId, clearDetail, readTasks]);

  useEffect(() => { void load(false); }, [load]);
  const refresh = useCallback(() => load(true), [load]);

  const changeStatus = async (task: KaneoTask, to: string) => {
    if (!sessionId || !mapping || loading || dialog || changing.current || to === task.statusId) return;
    const current = scope.current.begin("status");
    changing.current = true;
    setChangingTaskId(task.id);
    setStatusError(null);
    try {
      const result = value(await hostRef.current.request(client => client.plugin(kaneoContract)["change-status"]({
        sessionId, projectId: mapping.projectId, taskId: task.id, from: task.statusId, to,
      })));
      if (!current()) return;
      setTasks(previous => previous.map(item => item.id === task.id ? { ...item, ...result } : item));
      setDetail(previous => previous?.id === task.id ? { ...previous, ...result } : previous);
    } catch (error) {
      if (current()) setStatusError({ taskId: task.id, message: `Couldn’t save status. ${failure(error).message}` });
    } finally {
      if (current()) {
        changing.current = false;
        setChangingTaskId(null);
      }
    }
  };

  const selectTask = async (taskId: string) => {
    if (!sessionId) return;
    const current = scope.current.begin("detail");
    setSelectedId(taskId);
    setDetail(null);
    setDetailError(null);
    setDetailLoading(true);
    setTab("details");
    try {
      const result = value(await hostRef.current.request(client => client.plugin(kaneoContract).detail({ sessionId, taskId })));
      if (current()) setDetail(result);
    } catch (error) {
      if (current()) setDetailError(failure(error));
    } finally {
      if (current()) setDetailLoading(false);
    }
  };

  const loadProjects = async (id: string | null, dialogCurrent: () => boolean = () => true) => {
    const current = scope.current.begin("projects");
    setProjects([]);
    setProjectsLoading(!!id);
    if (!id) return;
    try {
      const result = value(await hostRef.current.request(client => client.plugin(kaneoContract).projects({ workspaceId: id })));
      if (current() && dialogCurrent()) setProjects(result);
    } catch (error) {
      if (current() && dialogCurrent()) setSettingsError(failure(error));
    } finally {
      if (current() && dialogCurrent()) setProjectsLoading(false);
    }
  };

  const loadChoices = async (id: string | null) => {
    const current = scope.current.begin("dialog");
    setSettingsError(null);
    setChoicesLoading(true);
    void loadProjects(id, current);
    try {
      const result = value(await hostRef.current.request(client => client.plugin(kaneoContract).workspaces({})));
      if (current()) setWorkspaces(result);
    } catch (error) {
      if (current()) setSettingsError(failure(error));
    } finally {
      if (current()) setChoicesLoading(false);
    }
  };

  const openSettings = () => {
    if (!sessionId || changing.current) return;
    scope.current.begin("save");
    setDialog(true);
    setSaving(false);
    setWorkspaceId(mapping?.workspaceId ?? null);
    setProjectId(mapping?.projectId ?? null);
    setWorkspaces([]);
    void loadChoices(mapping?.workspaceId ?? null);
  };

  const finishSettings = () => {
    scope.current.begin("dialog");
    scope.current.begin("projects");
    scope.current.begin("save");
    setDialog(false);
  };
  const closeSettings = () => {
    if (saving) return;
    finishSettings();
  };
  const changeWorkspace = (id: string | null) => {
    setWorkspaceId(id);
    setProjectId(null);
    setSettingsError(null);
    void loadProjects(id);
  };
  const save = async () => {
    if (!sessionId || !workspaceId || !projectId || saving) return;
    const current = scope.current.begin("save");
    setSaving(true);
    setSettingsError(null);
    try {
      const result = value(await hostRef.current.request(client => client.plugin(kaneoContract)["save-mapping"]({ sessionId, workspaceId, projectId })));
      if (!current()) return;
      const dataCurrent = scope.current.begin("data");
      clearDetail();
      setTasks([]);
      setStatuses([]);
      setStatusError(null);
      setMapping(result);
      setQuery("");
      setCollapsed(defaultCollapsed);
      setReadError(null);
      setLoading(true);
      finishSettings();
      setSaving(false);
      void readTasks(dataCurrent, true);
    } catch (error) {
      if (current()) setSettingsError(failure(error));
    } finally {
      if (current()) setSaving(false);
    }
  };

  return {
    host, sessionId, repository, mapping, tasks, loading, readError, refresh,
    statuses, nextStatuses: nextStatuses(statuses), changeStatus, changingTaskId, statusError,
    selectedId, detail, detailLoading, detailError, selectTask, back: clearDetail, tab, setTab,
    query, collapsed: query.trim() ? searchCollapsed : collapsed,
    setQuery: (next: string) => {
      if (!query.trim() && next.trim()) setSearchCollapsed([]);
      setQuery(next);
    },
    toggleGroup: (group: string) => (query.trim() ? setSearchCollapsed : setCollapsed)(previous =>
      previous.includes(group) ? previous.filter(item => item !== group) : [...previous, group]),
    dialog, workspaces, projects, workspaceId, projectId, choicesLoading, projectsLoading, settingsError, saving,
    openSettings, closeSettings, changeWorkspace, setProjectId, save,
    retryChoices: () => { void loadChoices(workspaceId); },
  };
}

function SessionProvider({ host, children }: PluginUIProviderProps<ReactNode>) {
  const state = useKaneoState(host, host.activeSessionId);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
export function KaneoProvider(props: PluginUIProviderProps<ReactNode>) {
  return <SessionProvider key={props.host.activeSessionId ?? "no-session"} {...props}/>;
}
export function useKaneo() {
  const state = useContext(Context);
  if (!state) throw new Error("Kaneo UI requires its provider");
  return state;
}
