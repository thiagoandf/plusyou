import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "../lib/storage.ts";

const KEY = "edit-token";
let token = readStored(KEY);
const listeners = new Set<() => void>();

export const getToken = () => token;

export function setToken(next: string | null) {
  token = next;
  writeStored(KEY, next);
  for (const listener of listeners) listener();
}

/** Whether this browser holds an edit token. The API still checks it on every write. */
export function useCanEdit(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => token !== null,
  );
}
