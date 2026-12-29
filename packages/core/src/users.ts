import type { RecipeChange } from "./changes.ts";

/** From most to least able. */
export const ROLES = ["admin", "editor", "contributor"] as const;
export type Role = (typeof ROLES)[number];

/** Someone signed in. */
export interface SessionUser {
  id: string;
  name: string;
  role: Role;
}

export interface UserAccount extends SessionUser {
  createdAt: string;
  /** False once their code has been revoked. */
  hasAccess: boolean;
  lastActiveAt: string | null;
}

/** The two accounts whose tokens are set on the server, so nobody can lock themselves out. */
export const OWNER_ID = "owner";
export const AGENT_ID = "agent";

export const canManageUsers = (user: SessionUser) => user.role === "admin";

/** Contributors may only change recipes they added themselves. */
export const canChangeRecipe = (user: SessionUser, createdBy: string | null) =>
  user.role !== "contributor" || createdBy === user.id;

export const EVENT_ACTIONS = [
  "recipe.create", "recipe.update", "recipe.delete", "recipe.restore",
  "user.create", "user.update", "user.code", "user.revoke",
  "session.start",
] as const;
export type EventAction = (typeof EVENT_ACTIONS)[number];
export const EVENT_KINDS = ["recipe", "user", "session"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

/** One line of the log. */
export interface LogEvent {
  id: number;
  at: string;
  actor: { id: string; name: string };
  action: EventAction;
  /** The recipe's slug and title, or the user's id and name, as they were then. */
  subject: { id: string; name: string } | null;
  details: { changes?: RecipeChange[]; role?: Role; previousRole?: Role; previousName?: string };
  /** Whether the version from before this event was kept. */
  restorable: boolean;
}

export interface RecipeHistory {
  /** Whether the person asking may change this recipe. */
  canChange: boolean;
  events: LogEvent[];
}
