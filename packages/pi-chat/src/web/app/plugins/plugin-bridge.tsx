import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

/** Separate channels prevent contribution publication from rerendering plugin roots. */
export class Channel<T> {
  private listeners = new Set<() => void>();
  constructor(private value: T) {}
  read = () => this.value;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  set(value: T) {
    if (Object.is(value, this.value)) return;
    this.value = value;
    this.listeners.forEach(listener => listener());
  }
}
export function useChannel<T>(channel: Channel<T>): T {
  return useSyncExternalStore(channel.subscribe, channel.read, channel.read);
}
interface Request { readonly target: HTMLElement; readonly content: ReactNode; }
export class Bridge {
  readonly requests = new Channel<ReadonlyMap<object, Request>>(new Map());
  set(key: object, request?: Request) {
    const next = new Map(this.requests.read());
    if (request) next.set(key, request);
    else next.delete(key);
    this.requests.set(next);
  }
}

/** The DOM outlet belongs to the shell; its React subtree belongs to the plugin. */
export function BridgeOutlet({ bridge, render }: { bridge: Bridge; render: () => ReactNode }) {
  const [target, setTarget] = useState<HTMLSpanElement | null>(null);
  const key = useRef({});
  useLayoutEffect(() => {
    if (!target) return;
    const requestKey = key.current;
    bridge.set(requestKey, { target, content: render() });
    return () => bridge.set(requestKey);
  }, [bridge, target, render]);
  return <span ref={setTarget} style={{ display: "contents" }} />;
}
export function BridgePortals({ bridge }: { bridge: Bridge }) {
  const requests = useChannel(bridge.requests);
  return <>{[...requests.values()].map(({ target, content }) => createPortal(content, target))}</>;
}
