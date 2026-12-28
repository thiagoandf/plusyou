import type { Recipe } from "@plusyou/core";
import { useSyncExternalStore } from "react";

const CACHE = "saved-recipes";
const KEY = "/saved-recipes";

// Missing in private windows of some browsers; the site then just needs a connection.
const open = async () => ("caches" in globalThis ? caches.open(CACHE) : null);

export async function readSavedCopy(): Promise<Recipe[] | null> {
  try {
    const response = await (await open())?.match(KEY);
    return response ? ((await response.json()) as { recipes: Recipe[] }).recipes : null;
  } catch {
    return null;
  }
}

export async function writeSavedCopy(copy: { recipes: Recipe[] }) {
  await (await open())?.put(KEY, Response.json(copy));
}

let using = false;
const listeners = new Set<() => void>();

export function setUsingSavedCopy(next: boolean) {
  if (next === using) return;
  using = next;
  for (const listener of listeners) listener();
}

/** Whether the page is showing the saved copy because the server couldn't be reached. */
export const useUsingSavedCopy = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => using,
  );
