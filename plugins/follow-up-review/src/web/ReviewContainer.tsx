import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Loader, Stack, Text } from "@mantine/core";
import type { PluginSidePanelProps, PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import { reviewContract, type Card, type Preview } from "../contract.js";
import { ConsentDialog } from "./ConsentDialog.js";
import { ReviewQueue } from "./ReviewQueue.js";

interface Props { host: PluginUIHost; sessionId: string; toolbar: PluginSidePanelProps<ReactNode> }
const waiting = "The review batch status is unavailable. Reconnect before scanning again.";

export function ReviewContainer({ host, sessionId, toolbar }: Props) {
  const { request, connected } = host;
  const [preview, setPreview] = useState<Preview | null>(null);
  const focus = host.useOverlayFocus(preview !== null);
  const [cards, setCards] = useState<Card[] | null>(null);
  const [resultId, setResultId] = useState<string>();
  const [jobId, setJob] = useState<string | null>(null);
  const [busy, setBusy] = useState<"scan" | "approve" | null>(null);
  const [error, setError] = useState("");
  const mounted = useRef(false);
  const latest = useRef(request);
  latest.current = request;
  const epoch = useRef(0);

  useEffect(() => {
    // Invalidate scans from an earlier effect lifetime before accepting responses again.
    epoch.current++;
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (!jobId || !connected) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (!jobId) return;
      try {
        const response = await latest.current(client => client.plugin(reviewContract).status({ sessionId, jobId }));
        if (!active) return;
        if (!response.ok) { setError(response.message); setJob(null); return; }
        if (response.value.status === "running") { timer = setTimeout(() => { void poll(); }, 950); return; }
        if (response.value.status === "failed") setError(response.value.message);
        else { setCards(response.value.cards); setResultId(jobId); setError(""); }
        setJob(null);
      } catch {
        if (active) {
          setError(waiting);
          timer = setTimeout(() => { void poll(); }, 1800);
        }
      }
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [jobId, connected, sessionId]);

  function cancelBatch(batch: Preview) {
    if (!batch.jobId) return;
    const jobId = batch.jobId;
    void latest.current(client => client.plugin(reviewContract).cancel({ sessionId, jobId })).catch(() => undefined);
  }

  async function scan() {
    if (busy || jobId || preview || !connected) return;
    setError("");
    setBusy("scan");
    const revision = ++epoch.current;
    try {
      const response = await request(client => client.plugin(reviewContract).prepare({ sessionId }));
      if (!mounted.current || revision !== epoch.current) {
        if (response.ok) cancelBatch(response.value);
        return;
      }
      if (!response.ok) { setError(response.message); return; }
      if (response.value.jobId) setPreview(response.value);
      else setCards([]);
    } catch { if (mounted.current && revision === epoch.current) setError("Unable to scan local session history."); }
    finally { if (mounted.current && revision === epoch.current) setBusy(null); }
  }

  async function approve() {
    if (!preview?.jobId || busy || !connected) return;
    const id = preview.jobId;
    setBusy("approve");
    setError("");
    try {
      const response = await request(client => client.plugin(reviewContract).approve({ sessionId, jobId: id }));
      if (!mounted.current) return;
      if (!response.ok) { setError(response.message); return; }
      setPreview(null);
      setJob(id);
    } catch {
      // The server might have accepted approval before disconnecting. Poll the same job; do not retry the send.
      if (mounted.current) { setPreview(null); setJob(id); setError(waiting); }
    } finally { if (mounted.current) setBusy(null); }
  }

  return <>
    {toolbar.renderToolbar(<toolbar.RefreshAction label="Scan worktree" disabled={!connected || !!preview || !!jobId || !!busy}
      state={jobId || busy ? "loading" : error ? "error" : "idle"} onRefresh={() => { void scan(); }} />)}
    <Stack p="sm" gap="sm" style={{ minWidth: 0, overflowY: "auto" }}>
      {jobId && <Text size="sm" role="status"><Loader size="xs" mr="xs" /> {connected ? "Ranking replies and drafting explanations…" : "Waiting to reconnect…"}</Text>}
      {error && !preview && <Text c="red" size="sm" role="alert">{error}</Text>}
      {cards?.length ? <ReviewQueue key={resultId} cards={cards} />
        : !jobId && <Stack align="flex-start" gap="xs">
          <Text size="sm" c="dimmed">{cards ? "No follow-ups to review." : "Scan the current worktree for follow-ups."}</Text>
          <Button size="compact-sm" variant="default" disabled={!connected || !!preview || !!busy}
            onClick={() => { void scan(); }}>Scan worktree</Button>
        </Stack>}
    </Stack>
    <ConsentDialog preview={preview} busy={busy === "approve"} connected={connected} error={error}
      onExit={focus.onExitTransitionEnd} onApprove={() => { void approve(); }} onCancel={() => {
        if (preview && busy !== "approve") { cancelBatch(preview); setPreview(null); setError(""); }
      }} />
  </>;
}
