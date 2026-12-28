import { type Language, LANGUAGE_IDS, matchLanguage } from "@plusyou/core";
import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "../lib/storage.ts";
import { en, type Messages } from "./en.ts";
import { ptBR } from "./pt-BR.ts";

export type { Messages };

const MESSAGES: Record<Language, Messages> = { en, "pt-BR": ptBR };
const KEY = "language";

/** The first of the browser's languages that the site has. */
function browserLanguage(): Language {
  const wanted = navigator.languages?.length ? navigator.languages : [navigator.language];
  const known = wanted.find((tag) => LANGUAGE_IDS.some((id) => id.split("-")[0] === tag.toLowerCase().split("-")[0]));
  return matchLanguage(known);
}

const chosenLanguage = () => LANGUAGE_IDS.find((id) => id === readStored(KEY));

let current: Language = chosenLanguage() ?? browserLanguage();
document.documentElement.lang = current;
const listeners = new Set<() => void>();

function apply(next: Language) {
  if (next === current) return;
  current = next;
  document.documentElement.lang = next;
  for (const listener of listeners) listener();
}

/** Remembers a choice. Choosing the browser's own language goes back to following the browser. */
export function setLanguage(next: Language) {
  writeStored(KEY, next === browserLanguage() ? null : next);
  apply(next);
}

window.addEventListener("languagechange", () => apply(chosenLanguage() ?? browserLanguage()));

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The language of the site, which is also the one recipes are read in when they have it. */
export const useLanguage = (): Language => useSyncExternalStore(subscribe, () => current);

export const useMessages = (): Messages => MESSAGES[useLanguage()];
