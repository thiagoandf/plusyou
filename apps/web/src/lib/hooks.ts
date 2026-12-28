import { type Language, matchLanguage } from "@plusyou/core";
import { useCallback, useEffect, useState } from "react";
import { readStored, writeStored } from "./storage.ts";

/** The language to read recipes in: the last one chosen, or else the browser's. */
export function usePreferredLanguage() {
  const [language, setLanguage] = useState<Language>(() => matchLanguage(readStored("language") ?? navigator.language));
  const choose = (next: Language) => {
    setLanguage(next);
    writeStored("language", next);
  };
  return [language, choose] as const;
}

interface AsyncState<T> {
  data?: T;
  error?: Error;
  loading: boolean;
}

/** Loads data, cancelling stale requests and keeping the last result while reloading. */
export function useAsync<T>(load: (signal: AbortSignal) => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<AsyncState<T>>({ loading: true });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ data: previous.data, loading: true }));
    load(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ data, loading: false }),
      (error) => !controller.signal.aborted && setState({ error, loading: false }),
    );
    return () => controller.abort();
  }, [...deps, attempt]);
  return { ...state, retry: useCallback(() => setAttempt((n) => n + 1), []) };
}

export function useDebounced<T>(value: T, delay: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

/** Stops the screen from sleeping while enabled. The browser drops the lock when the tab is hidden. */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let lock: WakeLockSentinel | undefined;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) next.release();
        else lock = next;
      } catch {
        // Refused, for example on low battery.
      }
    };
    acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      lock?.release();
    };
  }, [enabled]);
}
