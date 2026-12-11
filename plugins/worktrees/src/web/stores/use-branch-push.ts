import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { worktreesContract, type WorktreePushInspection, type WorktreePushIdentity } from "../../contract.js";
import type { WorktreeFailure } from "./WorktreesProvider.js";

type Phase = "closed" | "reading" | "confirm" | "pushing" | "error" | "done";

/** Captured-session Push workflow. The shell owns presentation and focus. */
export function useBranchPush(host: PluginUIHost) {
  const sessionId = host.activeSessionId ?? "";
  const status = host.sessions.find(session => session.sessionId === sessionId)?.status ?? "idle";
  const latest = useRef(host);
  latest.current = host;
  const generation = useRef(0);
  const pending = useRef(false);
  const inFlight = useRef(new Set<string>());
  const consent = useRef<WorktreePushIdentity | undefined>(undefined);
  const [details, setDetails] = useState<WorktreePushInspection>();
  const [phase, setPhase] = useState<Phase>("closed");
  const [failure, setFailure] = useState<WorktreeFailure>();
  const [remote, setRemote] = useState("");
  const [destination, setDestination] = useState("");

  useLayoutEffect(() => {
    generation.current++;
    pending.current = false;
    setDetails(undefined);
    consent.current = undefined;
    setPhase("closed");
    setFailure(undefined);
    setDestination("");
  }, [sessionId]);
  useEffect(() => () => { generation.current++; }, []);

  const inspect = useCallback(async () => {
    if (!sessionId || !latest.current.connected) return undefined;
    const token = generation.current;
    try {
      const result = await latest.current.request(client => client.plugin(worktreesContract)["inspect-push"]({ sessionId }));
      if (token !== generation.current) return undefined;
      if (!result.ok) { setFailure(result.error); return undefined; }
      setDetails(result.value);
      setRemote(previous => result.value.remotes.includes(previous) ? previous : result.value.remotes.includes("origin") ? "origin" : result.value.remotes.length === 1 ? result.value.remotes[0]! : "");
      return result.value;
    } catch {
      if (token === generation.current) setFailure({ code: "push-failed", message: "Could not inspect this branch. Check the connection and try again." });
      return undefined;
    }
  }, [sessionId]);

  useEffect(() => { void inspect(); }, [inspect, host.connected, status]);

  const send = useCallback(async (snapshot: WorktreePushInspection, chosenRemote: string, setUpstream: boolean) => {
    const token = generation.current;
    inFlight.current.add(sessionId);
    setPhase("pushing");
    setFailure(undefined);
    const targetRemote = setUpstream ? chosenRemote : snapshot.upstream?.remote;
    const targetBranch = setUpstream ? snapshot.sourceBranch : snapshot.upstream?.branch;
    setDestination(`${targetRemote ?? ""}/${targetBranch ?? ""}`);
    try {
      const result = await latest.current.request(client => client.plugin(worktreesContract).push({ sessionId, expected: snapshot.expected, setUpstream, ...(setUpstream ? { remote: chosenRemote } : {}) }));
      if (token !== generation.current) return;
      if (!result.ok) { setFailure(result.error); setPhase("error"); return; }
      setDestination(`${result.value.remote}/${result.value.branch}`);
      setPhase("done");
      void inspect();
    } catch {
      if (token === generation.current) {
        setFailure({ code: "push-failed", message: "Push could not be confirmed. Check the remote before retrying." });
        setPhase("error");
      }
    } finally {
      inFlight.current.delete(sessionId);
      if (token === generation.current) pending.current = false;
      if (latest.current.activeSessionId === sessionId) void inspect();
    }
  }, [sessionId, inspect]);

  const open = useCallback(async () => {
    if (!sessionId || pending.current || inFlight.current.has(sessionId) || !latest.current.connected) return;
    pending.current = true;
    const token = generation.current;
    setPhase("reading"); setFailure(undefined);
    const snapshot = await inspect();
    if (token !== generation.current) return;
    if (!snapshot) { pending.current = false; setPhase("error"); return; }
    consent.current = snapshot.expected;
    if (snapshot.upstream && !snapshot.busy && snapshot.sourceBranch && !snapshot.upToDate) {
      await send(snapshot, snapshot.upstream.remote, false);
      return;
    }
    pending.current = false;
    setPhase(snapshot.upToDate ? "done" : "confirm");
    if (snapshot.upstream) setDestination(`${snapshot.upstream.remote}/${snapshot.upstream.branch}`);
  }, [sessionId, inspect, send]);

  const confirm = useCallback(async () => {
    if (pending.current || inFlight.current.has(sessionId) || !latest.current.connected) return;
    pending.current = true;
    const token = generation.current;
    const expected = consent.current;
    const snapshot = await inspect();
    if (token !== generation.current) return;
    if (!snapshot) { pending.current = false; setPhase("error"); return; }
    if (!expected || expected.sourcePath !== snapshot.expected.sourcePath || expected.sourceHead !== snapshot.expected.sourceHead
      || expected.sourceBranch !== snapshot.expected.sourceBranch || expected.remoteConfiguration !== snapshot.expected.remoteConfiguration
      || expected.upstream?.remote !== snapshot.expected.upstream?.remote || expected.upstream?.branch !== snapshot.expected.upstream?.branch) {
      pending.current = false;
      setFailure({ code: "context-changed", message: "The checkout or destination changed. Review it and reopen Push." });
      setPhase("error"); return;
    }
    if (!snapshot.sourceBranch || snapshot.busy || !snapshot.remotes.length || (!snapshot.upstream && !remote)) {
      pending.current = false; return;
    }
    await send(snapshot, remote, !snapshot.upstream);
  }, [inspect, remote, send, sessionId]);

  const close = useCallback(() => {
    generation.current++;
    pending.current = false;
    consent.current = undefined;
    setPhase("closed"); setFailure(undefined);
  }, []);
  const unavailable = !sessionId ? "Select a session" : !host.connected ? "Disconnected" : inFlight.current.has(sessionId) ? "Push in progress" : status !== "idle" || details?.busy ? "Session working" : !details ? "Reading branch" : !details.sourceBranch ? "Detached HEAD" : !details.remotes.length ? "No remote" : details.upToDate ? "Up to date" : undefined;
  return { details, phase, failure, remote, setRemote, destination, open: () => void open(), confirm: () => void confirm(), close, refresh: () => void inspect(), unavailable };
}
