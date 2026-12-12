const maxCompletedEntries = 32;

// Share in-flight reads. Keep only successful results, with a bounded lifetime and size.
export function createReadCache<T>(ttlMs: number) {
  const completed = new Map<string, { value: T; expiresAt: number }>();
  const pending = new Map<string, Promise<T>>();

  function peek(key: string) {
    const entry = completed.get(key);
    if (!entry) return undefined;
    completed.delete(key);
    if (Date.now() >= entry.expiresAt) return undefined;
    completed.set(key, entry);
    return entry.value;
  }

  function read(key: string, load: () => Promise<T>, fresh = false): Promise<T> {
    const existing = pending.get(key);
    if (existing) return existing;
    if (fresh) completed.delete(key);
    const cached = peek(key);
    if (cached !== undefined) return Promise.resolve(cached);

    const result = Promise.resolve().then(load).then(value => {
      if (pending.get(key) !== result) return value;
      completed.set(key, { value, expiresAt: Date.now() + ttlMs });
      const oldest = completed.keys().next().value;
      if (completed.size > maxCompletedEntries && oldest !== undefined) completed.delete(oldest);
      return value;
    }).finally(() => { if (pending.get(key) === result) pending.delete(key); });
    pending.set(key, result);
    return result;
  }

  return {
    peek, read,
    invalidate(key: string) {
      completed.delete(key);
      pending.delete(key);
    },
  };
}
