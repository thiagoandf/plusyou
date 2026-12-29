import type { Role, SessionUser, UserAccount } from "@plusyou/core";
import { insertEvent } from "./d1-events.ts";
import type { NewEvent, UserStore } from "./types.ts";

interface AccountRow extends SessionUser {
  created_at: string;
  has_access: number;
  last_active_at: string | null;
}

export class D1UserStore implements UserStore {
  constructor(private readonly db: D1Database) {}

  async list(): Promise<UserAccount[]> {
    const { results } = await this.db
      .prepare(`SELECT id, name, role, created_at, code_hash IS NOT NULL AS has_access,
          (SELECT at FROM events WHERE actor_id = users.id ORDER BY events.id DESC LIMIT 1) AS last_active_at
        FROM users ORDER BY name COLLATE NOCASE`)
      .all<AccountRow>();
    return results.map(({ id, name, role, created_at, has_access, last_active_at }) => ({
      id, name, role, createdAt: created_at, hasAccess: Boolean(has_access), lastActiveAt: last_active_at,
    }));
  }

  get(id: string): Promise<SessionUser | null> {
    return this.db.prepare("SELECT id, name, role FROM users WHERE id = ?").bind(id).first<SessionUser>();
  }

  findByCode(codeHash: string): Promise<SessionUser | null> {
    return this.db.prepare("SELECT id, name, role FROM users WHERE code_hash = ?").bind(codeHash).first<SessionUser>();
  }

  insert(user: SessionUser & { codeHash: string; createdAt: string }, event: NewEvent): Promise<boolean> {
    return this.unlessNameTaken(
      this.db
        .prepare("INSERT INTO users (id, name, role, code_hash, created_at) VALUES (?, ?, ?, ?, ?)")
        .bind(user.id, user.name, user.role, user.codeHash, user.createdAt),
      event,
    );
  }

  update(id: string, { name, role }: { name: string; role: Role }, event: NewEvent): Promise<boolean> {
    return this.unlessNameTaken(this.db.prepare("UPDATE users SET name = ?, role = ? WHERE id = ?").bind(name, role, id), event);
  }

  async setCode(id: string, codeHash: string | null, event: NewEvent): Promise<void> {
    await this.db.batch([
      this.db.prepare("UPDATE users SET code_hash = ? WHERE id = ?").bind(codeHash, id),
      insertEvent(this.db, event),
    ]);
  }

  private async unlessNameTaken(statement: D1PreparedStatement, event: NewEvent): Promise<boolean> {
    try {
      await this.db.batch([statement, insertEvent(this.db, event)]);
      return true;
    } catch (error) {
      if (String(error).includes("UNIQUE constraint failed: users.name")) return false;
      throw error;
    }
  }
}
