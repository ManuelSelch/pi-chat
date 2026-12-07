// @vitest-environment jsdom
import { StrictMode, useState } from "react";
import { act, cleanup, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";
import { PluginProvider, PluginOverlayOutlet, usePluginCommands, usePluginOverlayOpen } from "../PluginProvider.js";
import { examplePlugin, host } from "./plugin-fixture.js";

let example: ReturnType<typeof examplePlugin>;
beforeEach(() => { example = examplePlugin(); });
afterEach(cleanup);

it("unmounts plugin providers and overlays with ordinary React cleanup", () => {
  const { result, unmount } = renderHook(() => usePluginCommands("menus"), {
    wrapper: ({ children }) => <PluginProvider plugins={[example.plugin]} host={host}>{children}<PluginOverlayOutlet /></PluginProvider>,
  });
  act(() => result.current[0]!.run());
  expect(screen.getByText("example overlay")).toBeTruthy();

  unmount();

  expect(example.dispose).toHaveBeenCalledOnce();
  expect(screen.queryByText("example overlay")).toBeNull();
});

it("keeps outer provider state when an inner plugin is unmounted", () => {
  const inner = examplePlugin("inner");
  let plugins = [example.plugin, inner.plugin];
  const { result, rerender } = renderHook(() => ({ commands: usePluginCommands("menus"), blocking: usePluginOverlayOpen() }), {
    wrapper: ({ children }) => <PluginProvider plugins={plugins} host={host}>{children}</PluginProvider>,
  });
  act(() => result.current.commands[0]!.run());

  plugins = [example.plugin];
  rerender();

  expect(result.current.blocking).toBe(true);
  expect(result.current.commands).toHaveLength(1);
  expect(inner.dispose).toHaveBeenCalledOnce();
});

it.each([0, 1])("removing provider %s preserves shell and unrelated state", index => {
  const middle = examplePlugin("middle");
  const last = examplePlugin("last");
  let plugins = [example.plugin, middle.plugin, last.plugin];
  let mounts = 0;
  const { result, rerender } = renderHook(() => {
    const [identity] = useState(() => ++mounts);
    return { identity, commands: usePluginCommands("menus"), blocking: usePluginOverlayOpen() };
  }, { wrapper: ({ children }) => <PluginProvider plugins={plugins} host={host}>{children}</PluginProvider> });
  act(() => result.current.commands[2]!.run());
  plugins = plugins.filter((_, position) => position !== index);
  rerender();
  expect(result.current.identity).toBe(1);
  expect(result.current.blocking).toBe(true);
  expect(last.dispose).not.toHaveBeenCalled();
});

it("restarts only the generation target and makes retained actions inert after suspension/removal", () => {
  const other = examplePlugin("other");
  let generation = 0;
  let active = true;
  let present = true;
  const { result, rerender } = renderHook(() => ({ commands: usePluginCommands("menus"), blocking: usePluginOverlayOpen() }), {
    wrapper: ({ children }) => <PluginProvider plugins={[...(present ? [{ ...example.plugin, generation, active }] : []), other.plugin]} host={host}>{children}</PluginProvider>,
  });
  const retained = result.current.commands[0]!;
  act(() => result.current.commands[1]!.run());
  active = false;
  rerender();
  act(() => retained.run());
  expect(example.run).not.toHaveBeenCalled();
  active = true;
  generation++;
  rerender();
  expect(example.dispose).toHaveBeenCalledOnce();
  expect(other.dispose).not.toHaveBeenCalled();
  expect(result.current.blocking).toBe(true);
  present = false;
  rerender();
  act(() => retained.run());
  expect(example.run).not.toHaveBeenCalled();
});

it("binds one live command under StrictMode probing", () => {
  const { result } = renderHook(() => usePluginCommands("menus"), {
    wrapper: ({ children }) => <StrictMode><PluginProvider plugins={[example.plugin]} host={host}>{children}</PluginProvider></StrictMode>,
  });

  act(() => result.current[0]!.run());

  expect(result.current).toHaveLength(1);
  expect(example.run).toHaveBeenCalledOnce();
});
