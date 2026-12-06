// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { SessionDraftProvider, useSessionDrafts } from "../stores/SessionDraftProvider.js";

afterEach(cleanup);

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
