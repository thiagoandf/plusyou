import { type Language, LANGUAGE_IDS, matchLanguage } from "@plusyou/core";
import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "../lib/storage.ts";
import { en, type Messages } from "./en.ts";
import { ptBR } from "./pt-BR.ts";

export type { Messages };

const MESSAGES: Record<Language, Messages> = { en, "pt-BR": ptBR };
const KEY = "language";
const RECIPE_KEY = "recipe-language";

/** The first of the browser's languages that the site has. */
function browserLanguage(): Language {
  const wanted = navigator.languages?.length ? navigator.languages : [navigator.language];
  const known = wanted.find((tag) => LANGUAGE_IDS.some((id) => id.split("-")[0] === tag.toLowerCase().split("-")[0]));
  return matchLanguage(known);
}

const chosen = (key: string) => LANGUAGE_IDS.find((id) => id === readStored(key));

let current: Language = chosen(KEY) ?? browserLanguage();
/** Only set when recipes are read in another language than the site. */
let recipes: Language | undefined = chosen(RECIPE_KEY);
document.documentElement.lang = current;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function apply(next: Language) {
  if (next === current) return;
  current = next;
  document.documentElement.lang = next;
  notify();
}

/** Remembers a choice. Choosing the browser's own language goes back to following the browser. */
export function setLanguage(next: Language) {
  writeStored(KEY, next === browserLanguage() ? null : next);
  apply(next);
}

/** Sets the language of recipes alone. Choosing the site's language goes back to following the site. */
export function setRecipeLanguage(next: Language) {
  recipes = next === current ? undefined : next;
  writeStored(RECIPE_KEY, recipes ?? null);
  notify();
}

window.addEventListener("languagechange", () => apply(chosen(KEY) ?? browserLanguage()));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The language of the site. */
export const useLanguage = (): Language => useSyncExternalStore(subscribe, () => current);

/** The language to show recipes in, when they have it. */
export const useRecipeLanguage = (): Language => useSyncExternalStore(subscribe, () => recipes ?? current);

export const useMessages = (): Messages => MESSAGES[useLanguage()];
