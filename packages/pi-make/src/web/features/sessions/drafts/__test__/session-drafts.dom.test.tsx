// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import type { ReactNode } from "react";
import type { SessionReplacement } from "../../../../app/stores/app-state.js";
import { SessionDraftProvider, useSeedSessionDraft, useSessionDrafts } from "../stores/SessionDraftProvider.js";

afterEach(cleanup);

it("seeds only the destination draft and never overwrites edits", () => {
  const { result, rerender } = renderHook(id => ({ seed: useSeedSessionDraft(), draft: useSessionDrafts(id) }), {
    wrapper: SessionDraftProvider, initialProps: "source",
  });
  act(() => result.current.draft.setInput("Source draft"));
  act(() => result.current.seed("target", "Task context"));
  expect(result.current.draft.input).toBe("Source draft");
  rerender("target");
  expect(result.current.draft.input).toBe("Task context");
  act(() => result.current.draft.setInput("Edited task"));
  act(() => result.current.seed("target", "Try to replace"));
  expect(result.current.draft.input).toBe("Edited task");
});

it("keeps drafts for case-distinct history paths separate across runtime reopenings", () => {
  const { result, rerender } = renderHook(({ id, path }) => useSessionDrafts(id, path), {
    wrapper: SessionDraftProvider, initialProps: { id: "lower", path: "/saved.jsonl" },
  });

  act(() => result.current.setInput("Lower draft"));
  rerender({ id: "upper", path: "/Saved.jsonl" });
  expect(result.current.input).toBe("");
  act(() => result.current.setInput("Upper draft"));

  rerender({ id: "reopened-lower", path: "/saved.jsonl" });
  expect(result.current.input).toBe("Lower draft");
  rerender({ id: "reopened-upper", path: "/Saved.jsonl" });
  expect(result.current.input).toBe("Upper draft");
});

it("keeps unsaved drafts when paths arrive and restores them under a reopened runtime identity", () => {
  const { result, rerender } = renderHook(({ id, path }) => useSessionDrafts(id, path), { wrapper: SessionDraftProvider, initialProps: { id: "old", path: undefined as string | undefined } });

  act(() => result.current.setInput("Keep this draft"));
  rerender({ id: "old", path: "/saved.jsonl" });
  expect(result.current.input).toBe("Keep this draft");
  rerender({ id: "other", path: "/other.jsonl" });
  expect(result.current.input).toBe("");
  rerender({ id: "new", path: "/saved.jsonl" });
  expect(result.current.input).toBe("Keep this draft");

  act(() => result.current.setInput(""));
  rerender({ id: "old", path: "/saved.jsonl" });
  expect(result.current.input).toBe("");
});

it("hands a saved draft to the replacement session and path", () => {
  let handover: SessionReplacement | undefined;
  const wrapper = ({ children }: { children: ReactNode }) => <SessionDraftProvider handover={handover}>{children}</SessionDraftProvider>;
  const { result, rerender } = renderHook(({ id, path }) => useSessionDrafts(id, path), { wrapper, initialProps: { id: "old", path: "/old.jsonl" } });

  act(() => result.current.setInput("Implement the agreed plan"));
  handover = { revision: 1, previousSessionId: "old", sessionId: "new", previousSessionPath: "/old.jsonl", sessionPath: "/new.jsonl" };
  rerender({ id: "new", path: "/new.jsonl" });

  expect(result.current.input).toBe("Implement the agreed plan");
  rerender({ id: "old-runtime", path: "/old.jsonl" });
  expect(result.current.input).toBe("Implement the agreed plan");
});

it("hands an unwritten runtime-keyed draft to the continuation", () => {
  let handover: SessionReplacement | undefined;
  const wrapper = ({ children }: { children: ReactNode }) => <SessionDraftProvider handover={handover}>{children}</SessionDraftProvider>;
  const { result, rerender } = renderHook(({ id, path }) => useSessionDrafts(id, path), { wrapper, initialProps: { id: "old", path: undefined as string | undefined } });

  act(() => result.current.setInput("First implementation message"));
  handover = { revision: 1, previousSessionId: "old", sessionId: "new" };
  rerender({ id: "new", path: undefined });

  expect(result.current.input).toBe("First implementation message");
});
