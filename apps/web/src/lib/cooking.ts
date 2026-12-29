import type { Recipe } from "@plusyou/core";
import { useState } from "react";
import { readStored, writeStored } from "./storage.ts";

/** Phones often reload a page left in the background, so progress is kept while someone cooks. */
export interface Progress {
  /** Positions of the ingredients ticked off. */
  ticked: number[];
  /** What was typed as the yield, or null for the recipe's own. */
  yieldText: string | null;
}

type Saved = Record<string, Progress & { version: string; at: number }>;

const KEY = "cooking";
const KEPT_FOR_MS = 12 * 60 * 60 * 1000;
export const NO_PROGRESS: Progress = { ticked: [], yieldText: null };

function readAll(now: number): Saved {
  try {
    const saved: Saved = JSON.parse(readStored(KEY) ?? "{}");
    return Object.fromEntries(Object.entries(saved).filter(([, { at }]) => now - at < KEPT_FOR_MS));
  } catch {
    return {};
  }
}

type Version = Pick<Recipe, "slug" | "updatedAt">;

/** Progress is dropped when the recipe changes, since the ingredients may have moved. */
export function loadProgress({ slug, updatedAt }: Version, now = Date.now()): Progress {
  const saved = readAll(now)[slug];
  return saved?.version === updatedAt ? { ticked: saved.ticked, yieldText: saved.yieldText } : NO_PROGRESS;
}

export function saveProgress({ slug, updatedAt }: Version, progress: Progress, now = Date.now()) {
  const { [slug]: _, ...others } = readAll(now);
  const empty = progress.ticked.length === 0 && progress.yieldText === null;
  writeStored(KEY, JSON.stringify(empty ? others : { ...others, [slug]: { ...progress, version: updatedAt, at: now } }));
}

export function useCookingProgress(recipe: Version) {
  const [progress, setProgress] = useState(() => loadProgress(recipe));
  const change = (changes: Partial<Progress>) => {
    const next = { ...progress, ...changes };
    setProgress(next);
    saveProgress(recipe, next);
  };
  return [progress, change] as const;
}
