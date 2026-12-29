import { AGENT_ID, type LogEvent, OWNER_ID } from "@plusyou/core";
import { type ReactNode } from "react";
import { Link } from "react-router";
import { type Messages, useLanguage, useMessages } from "../i18n/index.ts";
import { ChangeList } from "./ChangeList.tsx";

export function actorName({ id, name }: { id: string; name: string }, m: Messages): string {
  if (id === OWNER_ID) return m.people.owner;
  if (id === AGENT_ID) return m.people.agent;
  return name;
}

function Sentence({ event, linked }: { event: LogEvent; linked: boolean }) {
  const m = useMessages();
  const { action, subject, details } = event;
  const isRecipe = action.startsWith("recipe.");
  return (
    <>
      <strong>{actorName(event.actor, m)}</strong> {(!linked && m.log.actionsHere[action]) || m.log.actions[action]}
      {/* On the recipe's own page, its name goes without saying. */}
      {subject && (linked || !isRecipe) && (
        <> {isRecipe ? <Link to={`/recipes/${subject.id}`}>{subject.name}</Link> : subject.name}</>
      )}
      {details.previousName && <span className="muted"> · {m.log.renamed(details.previousName)}</span>}
      {details.role && (
        <span className="muted"> · {details.previousRole && `${m.roles[details.previousRole]} → `}{m.roles[details.role]}</span>
      )}
    </>
  );
}

/** Lines of the log. `actions` can add a button to each. */
export function EventList({ events, linked = false, actions }: {
  events: LogEvent[];
  /** Names the recipe each line is about, with a link to it. */
  linked?: boolean;
  actions?: (event: LogEvent) => ReactNode;
}) {
  const m = useMessages();
  const language = useLanguage();
  const format = new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" });
  return (
    <ul className="events">
      {events.map((event) => {
        const { changes } = event.details;
        return (
          <li key={event.id}>
            <time dateTime={event.at}>{format.format(new Date(event.at))}</time>
            <div>
              <p><Sentence event={event} linked={linked} /></p>
              {changes && changes.length > 0 && (
                <details>
                  <summary>{m.log.seeChanges}</summary>
                  <ChangeList changes={changes} />
                </details>
              )}
              {actions?.(event)}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
