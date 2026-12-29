import { AGENT_ID, EVENT_KINDS, type EventKind, type LogEvent, OWNER_ID, type UserAccount } from "@plusyou/core";
import { useState } from "react";
import { api } from "../api/client.ts";
import { errorText } from "../i18n/errors.ts";
import { useMessages } from "../i18n/index.ts";
import { useAsync } from "../lib/hooks.ts";
import { EventList } from "./EventList.tsx";
import { Panel } from "./Panel.tsx";
import { Problem } from "./Problem.tsx";

/** Everything that has happened on the site, newest first. `version` changes when there may be more. */
export function ActivityLog({ users, version }: { users: UserAccount[]; version: number }) {
  const m = useMessages();
  const [actor, setActor] = useState("");
  const [kind, setKind] = useState<EventKind | "">("");
  const first = useAsync((signal) => api.listEvents({ actor, kind }, signal), [actor, kind, version]);
  // Older pages belong to the first page they were loaded after.
  const [older, setOlder] = useState<{ after: unknown; events: LogEvent[]; more: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rest = older && older.after === first.data ? older : null;
  const events = [...(first.data?.events ?? []), ...(rest?.events ?? [])];
  const more = rest ? rest.more : first.data?.more;

  async function loadMore() {
    setError(null);
    try {
      const page = await api.listEvents({ actor, kind, before: events.at(-1)!.id });
      setOlder({ after: first.data, events: [...(rest?.events ?? []), ...page.events], more: page.more });
    } catch (problem) {
      setError(errorText(problem, m));
    }
  }

  return (
    <Panel title={m.log.title} className="activity">
      <div className="panel-body field-row">
        <label className="field">
          <span>{m.log.who}</span>
          <select value={actor} onChange={(e) => setActor(e.target.value)}>
            <option value="">{m.log.everyone}</option>
            <option value={OWNER_ID}>{m.people.owner}</option>
            <option value={AGENT_ID}>{m.people.agent}</option>
            {users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span>{m.log.what}</span>
          <select value={kind} onChange={(e) => setKind(e.target.value as EventKind | "")}>
            <option value="">{m.log.everything}</option>
            {EVENT_KINDS.map((id) => <option key={id} value={id}>{m.log.kinds[id]}</option>)}
          </select>
        </label>
      </div>
      {first.error ? <Problem error={first.error} onRetry={first.retry} /> : (
        <>
          {first.data && events.length === 0 && <p className="panel-body muted">{m.log.empty}</p>}
          <EventList events={events} linked />
          {error && <p className="panel-body error" role="alert">{error}</p>}
          {more && <button type="button" className="link-button more" onClick={loadMore}>{m.log.loadMore}</button>}
        </>
      )}
    </Panel>
  );
}
