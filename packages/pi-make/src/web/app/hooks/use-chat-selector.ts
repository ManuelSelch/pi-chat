import { useMemo, useSyncExternalStore } from "react";
import type { ChatSnapshot, ChatStore } from "../stores/chat-store.js";

function shallowEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
  const a = Object.keys(left), b = Object.keys(right);
  return a.length === b.length && a.every(key => Object.hasOwn(right, key) && Object.is(Reflect.get(left, key), Reflect.get(right, key)));
}
function sameSelection(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every(key => Object.hasOwn(right, key) &&
    ((key === "app" || key === "state") ? shallowEqual(Reflect.get(left, key), Reflect.get(right, key)) : Object.is(Reflect.get(left, key), Reflect.get(right, key))));
}

/** Cache selector output: getSnapshot must never manufacture a new reference per read. */
export function useChatSelector<T>(store: ChatStore, select: (snapshot: ChatSnapshot) => T): T {
  const getSelection = useMemo(() => {
    let previous: ChatSnapshot | undefined;
    let selected: T;
    return () => {
      const snapshot = store.getSnapshot();
      if (snapshot === previous) return selected;
      const next = select(snapshot);
      if (!previous || !sameSelection(selected, next)) selected = next;
      previous = snapshot;
      return selected;
    };
  }, [store, select]);
  return useSyncExternalStore(store.subscribe, getSelection, getSelection);
}
