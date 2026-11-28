"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * A piece of text that is remembered for this browser tab, so it is still there
 * after opening a request and coming back, or after the page is reloaded.
 * It is cleared when the tab is closed. When the browser blocks storage
 * (some private windows) it is remembered in memory instead.
 */
const listeners = new Set<() => void>();
const memory = new Map<string, string>();

function read(key: string): string {
  try {
    const saved = window.sessionStorage.getItem(key);
    if (saved !== null) return saved;
  } catch {
    // Storage is blocked: fall back to memory.
  }
  return memory.get(key) ?? "";
}

function write(key: string, value: string) {
  memory.set(key, value);
  try {
    if (value) window.sessionStorage.setItem(key, value);
    else window.sessionStorage.removeItem(key);
  } catch {
    // Storage is blocked: memory already has it.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useStoredText(key: string): readonly [string, (value: string) => void] {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => "",
  );
  const set = useCallback((next: string) => write(key, next), [key]);
  return [value, set] as const;
}
