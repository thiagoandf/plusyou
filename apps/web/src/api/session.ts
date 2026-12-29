import type { SessionUser } from "@plusyou/core";
import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "../lib/storage.ts";

const TOKEN_KEY = "edit-token";
const USER_KEY = "session-user";

function storedUser(): SessionUser | null {
  try {
    return JSON.parse(readStored(USER_KEY) ?? "null");
  } catch {
    return null;
  }
}

let token = readStored(TOKEN_KEY);
let user = token === null ? null : storedUser();
const listeners = new Set<() => void>();

/** The code this browser signs in with. */
export const getToken = () => token;

export function setSession(next: { token: string; user: SessionUser } | null) {
  token = next?.token ?? null;
  // Kept as the same object while nothing changes, so pages don't load again.
  if (JSON.stringify(next?.user ?? null) !== JSON.stringify(user)) user = next?.user ?? null;
  writeStored(TOKEN_KEY, token);
  writeStored(USER_KEY, user && JSON.stringify(user));
  for (const listener of listeners) listener();
}

/** Who is signed in here. This only decides what to show; the API checks every request. */
export function useUser(): SessionUser | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => user,
  );
}
