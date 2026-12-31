import { makeAutoObservable, observable, runInAction } from 'mobx';
import { useCallback, useEffect } from 'react';
import { api } from '../services/api';
import type { Topic } from '../types/types';
import { keepSame } from '../utils/keepSame';

/** Everything read from the server, kept by address. A message from the server marks a topic as old, and what is on screen is read again. */
class Entry {
  // Every address has its own type; useApi<T> gives it.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any = undefined;
  error: unknown = null;
  loading = false;
  stale = true;
  users = 0;
  run = 0;
  /** A page that opens after this moment reads again. */
  goodUntil = Infinity;
  constructor(
    readonly url: string,
    readonly topics: Topic[],
  ) {
    makeAutoObservable(this, {
      url: false,
      topics: false,
      users: false,
      run: false,
      goodUntil: false,
      data: observable.ref,
    });
  }
}

/** How long an answer that was read ahead counts as new. */
const AHEAD_MS = 30_000;

class DataStore {
  entries = new Map<string, Entry>();
  private pending = new Set<Topic>();
  private timer: ReturnType<typeof setTimeout> | undefined;

  entry(url: string, topics: Topic[]) {
    let e = this.entries.get(url);
    if (!e) this.entries.set(url, (e = new Entry(url, topics)));
    return e;
  }
  async fetch(e: Entry) {
    const run = (e.run += 1);
    e.goodUntil = Infinity;
    runInAction(() => {
      e.loading = true;
      e.stale = false;
    });
    try {
      const data = await api.get(e.url);
      if (run === e.run)
        runInAction(() => {
          e.data = keepSame(e.data, data);
          e.error = null;
          e.loading = false;
        });
    } catch (error) {
      if (run === e.run)
        runInAction(() => {
          e.error = error;
          e.loading = false;
        });
    }
  }
  /** Reads an address that a page is about to ask for. What is already here is shown at once anyway, and read again then. */
  async ahead<T>(url: string, topics: Topic[]): Promise<T | undefined> {
    const e = this.entry(url, topics);
    if (e.users > 0 || !e.stale || e.data !== undefined) return e.data as T | undefined;
    const reading = this.fetch(e);
    e.goodUntil = Date.now() + AHEAD_MS;
    await reading;
    return e.data as T | undefined;
  }
  /** Several messages in a moment become one read. */
  invalidate(...topics: Topic[]) {
    topics.forEach((t) => this.pending.add(t));
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const now = this.pending;
      this.pending = new Set();
      for (const [key, e] of this.entries) {
        if (!e.topics.some((t) => now.has(t))) continue;
        if (e.users > 0) void this.fetch(e);
        else this.entries.delete(key);
      }
    }, 120);
  }
  /** Shows a change at once in every place that holds this kind of data; the next read confirms or corrects it. */
  patch<T>(prefix: string, change: (data: T) => T) {
    runInAction(() => {
      for (const e of this.entries.values()) {
        if (e.data === undefined || !e.url.startsWith(prefix)) continue;
        e.run += 1; // an answer already on its way is older than this change
        e.data = keepSame(e.data, change(e.data as T));
        e.loading = false;
      }
    });
  }
  refreshAll() {
    for (const [key, e] of this.entries)
      if (e.users > 0) void this.fetch(e);
      else this.entries.delete(key);
  }
  clear() {
    this.entries.clear();
    this.pending.clear();
    clearTimeout(this.timer);
  }
}
export const dataStore = new DataStore();

export interface ApiState<T> {
  data: T | undefined;
  loading: boolean;
  error: unknown;
  reload: () => void;
}
/** Reads an address and keeps it fresh while the component is on screen. Use inside observer(). `null` = nothing to read yet. */
export const useApi = <T>(url: string | null, ...topics: Topic[]): ApiState<T> => {
  const e = url ? dataStore.entry(url, topics) : null;
  useEffect(() => {
    if (!e) return;
    // The entry may have been dropped between the first drawing and this moment.
    dataStore.entries.set(e.url, e);
    e.users += 1;
    if (e.stale || e.error || Date.now() > e.goodUntil) void dataStore.fetch(e);
    return () => {
      e.users -= 1;
      if (e.users === 0) e.stale = true;
    };
  }, [e]);
  const reload = useCallback(() => {
    if (e) void dataStore.fetch(e);
  }, [e]);
  return {
    data: e?.data as T | undefined,
    loading: Boolean(e) && e!.data === undefined && !e!.error,
    error: e?.data === undefined ? (e?.error ?? null) : null,
    reload,
  };
};
