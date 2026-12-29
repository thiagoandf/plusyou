import type {
  EventKind,
  LogEvent,
  Recipe,
  RecipeFilter,
  RecipeSummary,
  Role,
  SessionUser,
  TagCount,
  UserAccount,
} from "@plusyou/core";

/** A recipe with what the public doesn't get to see. */
export interface StoredRecipe {
  recipe: Recipe;
  /** The id of the user who added it. */
  createdBy: string | null;
}

/** Something to write in the log. */
export type NewEvent = Omit<LogEvent, "id" | "restorable"> & {
  /** The recipe before the change, so it can be restored. */
  before?: StoredRecipe | null;
};

/**
 * Everything the API needs from a database for recipes. To move off D1,
 * implement the interfaces in this file and swap them in src/index.ts.
 * A change and its event are saved together or not at all.
 */
export interface RecipeStore {
  list(filter: RecipeFilter): Promise<RecipeSummary[]>;
  get(slug: string): Promise<StoredRecipe | null>;
  /** Returns false, changing nothing, when the slug is already taken. */
  insert(stored: StoredRecipe, event: NewEvent): Promise<boolean>;
  /** Creates or fully replaces. Replacing keeps who added it. */
  save(stored: StoredRecipe, event: NewEvent | null): Promise<void>;
  delete(slug: string, event: NewEvent): Promise<void>;
  listTags(): Promise<TagCount[]>;
  exportAll(): Promise<Recipe[]>;
}

export interface EventFilter {
  actorId?: string;
  kind?: EventKind;
  /** Only events with a lower id, for paging. */
  before?: number;
  limit: number;
}

export interface EventLog {
  add(event: NewEvent): Promise<void>;
  /** Newest first. */
  list(filter: EventFilter): Promise<LogEvent[]>;
  forRecipe(slug: string): Promise<LogEvent[]>;
  /** The version kept with an event about this recipe. */
  versionBefore(eventId: number, slug: string): Promise<StoredRecipe | null>;
}

export interface UserStore {
  list(): Promise<UserAccount[]>;
  get(id: string): Promise<SessionUser | null>;
  findByCode(codeHash: string): Promise<SessionUser | null>;
  /** Returns false when the name is taken. */
  insert(user: SessionUser & { codeHash: string; createdAt: string }, event: NewEvent): Promise<boolean>;
  /** Returns false when the name is taken. */
  update(id: string, changes: { name: string; role: Role }, event: NewEvent): Promise<boolean>;
  /** Null removes access. */
  setCode(id: string, codeHash: string | null, event: NewEvent): Promise<void>;
}
