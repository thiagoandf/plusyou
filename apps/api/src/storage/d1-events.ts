import type { EventAction, LogEvent } from "@plusyou/core";
import type { EventFilter, EventLog, NewEvent, StoredRecipe } from "./types.ts";

interface EventRow {
  id: number;
  at: string;
  actor_id: string;
  actor_name: string;
  action: EventAction;
  subject_id: string | null;
  subject_name: string | null;
  details: string;
  restorable: number;
}

const COLUMNS = "id, at, actor_id, actor_name, action, subject_id, subject_name, details, before IS NOT NULL AS restorable";

const toEvent = (row: EventRow): LogEvent => ({
  id: row.id,
  at: row.at,
  actor: { id: row.actor_id, name: row.actor_name },
  action: row.action,
  subject: row.subject_id === null ? null : { id: row.subject_id, name: row.subject_name ?? "" },
  details: JSON.parse(row.details),
  restorable: Boolean(row.restorable),
});

/** For use in a batch with the change the event describes. */
export const insertEvent = (db: D1Database, { at, actor, action, subject, details, before }: NewEvent) =>
  db
    .prepare(`INSERT INTO events (at, actor_id, actor_name, action, subject_id, subject_name, details, before)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(
      at, actor.id, actor.name, action, subject?.id ?? null, subject?.name ?? null,
      JSON.stringify(details), before ? JSON.stringify(before) : null,
    );

export class D1EventLog implements EventLog {
  constructor(private readonly db: D1Database) {}

  async add(event: NewEvent): Promise<void> {
    await insertEvent(this.db, event).run();
  }

  async list({ actorId, kind, before, limit }: EventFilter): Promise<LogEvent[]> {
    const { results } = await this.db
      .prepare(`SELECT ${COLUMNS} FROM events
        WHERE (?1 IS NULL OR actor_id = ?1) AND (?2 IS NULL OR action GLOB ?2 || '.*') AND (?3 IS NULL OR id < ?3)
        ORDER BY id DESC LIMIT ?4`)
      .bind(actorId ?? null, kind ?? null, before ?? null, limit)
      .all<EventRow>();
    return results.map(toEvent);
  }

  async forRecipe(slug: string): Promise<LogEvent[]> {
    const { results } = await this.db
      .prepare(`SELECT ${COLUMNS} FROM events WHERE subject_id = ? AND action GLOB 'recipe.*' ORDER BY id DESC LIMIT 200`)
      .bind(slug)
      .all<EventRow>();
    return results.map(toEvent);
  }

  async versionBefore(eventId: number, slug: string): Promise<StoredRecipe | null> {
    const json = await this.db
      .prepare("SELECT before FROM events WHERE id = ? AND subject_id = ? AND action GLOB 'recipe.*'")
      .bind(eventId, slug)
      .first<string | null>("before");
    return json ? JSON.parse(json) : null;
  }
}
