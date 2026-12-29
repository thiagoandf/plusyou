import { refreshSavedCopy, refreshSession } from "../api/client.ts";

const REFRESH_MS = 10 * 60 * 1000;

let updated = false;

/**
 * Whether a newer version of the site is installed than the one running. The
 * layout then reloads on the next page change, so nothing on screen is lost.
 */
export const hasUpdate = () => updated;

/** Keeps the site and its recipes available without a connection, and up to date. */
export async function startOffline() {
  let refreshed = Date.now();
  void refreshSavedCopy();
  void refreshSession();
  window.addEventListener("online", refreshSavedCopy);

  let registration: ServiceWorkerRegistration | undefined;
  // An installed app can stay open for days, so look again when it comes back into view.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Date.now() - refreshed < REFRESH_MS) return;
    refreshed = Date.now();
    void refreshSavedCopy();
    void refreshSession();
    registration?.update().catch(() => {});
  });

  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // The very first install also takes control of the page, but isn't an update.
  let controlled = navigator.serviceWorker.controller !== null;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    updated = controlled;
    controlled = true;
  });
  registration = await navigator.serviceWorker.register("/sw.js").catch(() => undefined);
}
