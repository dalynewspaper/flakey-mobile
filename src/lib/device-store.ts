import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useSyncExternalStore } from 'react';

/**
 * Small JSON values kept on this phone (AsyncStorage), shared live between
 * every component that reads the same key. Loads lazily on first use.
 */
type Entry = { value: unknown; loaded: boolean; ready: Promise<void>; listeners: Set<() => void> };
const entries = new Map<string, Entry>();

function entry(key: string): Entry {
  let e = entries.get(key);
  if (!e) {
    e = { value: undefined, loaded: false, ready: Promise.resolve(), listeners: new Set() };
    entries.set(key, e);
    const created = e;
    created.ready = AsyncStorage.getItem(key)
      .then((raw) => {
        // A write that landed before the read finished wins.
        if (!created.loaded) created.value = raw ? JSON.parse(raw) : undefined;
      })
      .catch(() => undefined)
      .finally(() => {
        created.loaded = true;
        created.listeners.forEach((l) => l());
      });
  }
  return e;
}

/** Resolves once the stored value has been read, so `readDeviceValue` is the real thing. */
export function loadDeviceValue(key: string): Promise<void> {
  return entry(key).ready;
}

export function readDeviceValue<T>(key: string, fallback: T): T {
  const e = entry(key);
  return (e.value as T | undefined) ?? fallback;
}

export function writeDeviceValue<T>(key: string, value: T) {
  const e = entry(key);
  e.value = value;
  e.loaded = true;
  e.listeners.forEach((l) => l());
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => undefined);
}

/** `[value, set, loaded]` for a key; `key` undefined (e.g. signed out) gives the fallback. */
export function useDeviceValue<T>(key: string | undefined, fallback: T): [T, (value: T) => void, boolean] {
  const subscribe = useCallback(
    (l: () => void) => {
      if (!key) return () => undefined;
      const e = entry(key);
      e.listeners.add(l);
      return () => {
        e.listeners.delete(l);
      };
    },
    [key],
  );
  const value = useSyncExternalStore(subscribe, () => (key ? (entry(key).value as T | undefined) : undefined));
  const loaded = useSyncExternalStore(subscribe, () => (key ? entry(key).loaded : true));
  return [value ?? fallback, (v: T) => key && writeDeviceValue(key, v), loaded];
}
