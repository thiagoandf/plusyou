import type { LogEvent, RecipeHistory } from "@plusyou/core";
import { useState } from "react";
import { api } from "../api/client.ts";
import { errorText } from "../i18n/errors.ts";
import { useMessages } from "../i18n/index.ts";
import { EventList } from "./EventList.tsx";
import { Panel } from "./Panel.tsx";

const SHOWN = 5;

/** Who changed a recipe, for people who are signed in. */
export function HistoryPanel({ slug, history, onRestored }: {
  slug: string;
  history: RecipeHistory;
  onRestored: () => void;
}) {
  const m = useMessages();
  const [all, setAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { events, canChange } = history;

  async function restore(event: LogEvent) {
    if (!window.confirm(event.action === "recipe.delete" ? m.log.confirmBringBack : m.log.confirmRestore)) return;
    setBusy(true);
    setError(null);
    try {
      await api.restoreRecipe(slug, event.id);
      onRestored();
    } catch (problem) {
      setError(errorText(problem, m));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title={m.log.history} className="history">
      {error && <p className="panel-body error" role="alert">{error}</p>}
      {events.length === 0 && <p className="panel-body muted">{m.log.noHistory}</p>}
      <EventList
        events={all ? events : events.slice(0, SHOWN)}
        actions={(event) => canChange && event.restorable && (
          <button type="button" className="link-button" disabled={busy} onClick={() => restore(event)}>
            {event.action === "recipe.delete" ? m.log.bringBack : m.log.restore}
          </button>
        )}
      />
      {!all && events.length > SHOWN && (
        <button type="button" className="link-button more" onClick={() => setAll(true)}>{m.log.showAll(events.length)}</button>
      )}
    </Panel>
  );
}
