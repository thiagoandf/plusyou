import { useSyncExternalStore } from "react";
import { readStored, writeStored } from "./storage.ts";

export type Theme = "dark" | "light";

/** The colour around the page in an installed app; the same as --background in base.css. */
const BACKGROUND: Record<Theme, string> = { dark: "#0a0a0a", light: "#fafafa" };
const KEY = "theme";
const deviceIsLight = window.matchMedia("(prefers-color-scheme: light)");
const deviceTheme = (): Theme => (deviceIsLight.matches ? "light" : "dark");
const listeners = new Set<() => void>();

/** public/theme.js has already applied the right one by the time this runs. */
const current = (): Theme => (document.documentElement.dataset.theme === "light" ? "light" : "dark");

function apply(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')!.content = theme;
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content = BACKGROUND[theme];
  for (const listener of listeners) listener();
}

/** Remembers a choice. Choosing what the device uses goes back to following the device. */
export function setTheme(theme: Theme) {
  writeStored(KEY, theme === deviceTheme() ? null : theme);
  apply(theme);
}

// Phones often switch by themselves in the evening.
deviceIsLight.addEventListener("change", () => {
  if (readStored(KEY) === null) apply(deviceTheme());
});

export const useTheme = (): Theme =>
  useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, current);
