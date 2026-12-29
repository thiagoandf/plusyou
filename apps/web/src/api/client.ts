import {
  countTags,
  type EventKind,
  filterRecipes,
  type LogEvent,
  type Recipe,
  type RecipeHistory,
  type RecipeInput,
  type RecipeSummary,
  type Role,
  type SessionUser,
  type TagCount,
  type UserAccount,
} from "@plusyou/core";
import { API_BASE } from "../config.ts";
import { readSavedCopy, setUsingSavedCopy, writeSavedCopy } from "./saved-copy.ts";
import { getToken, setSession } from "./session.ts";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly issues: { path: string; message: string }[] = [],
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  { method = "GET", body, token = getToken(), signal, headers: extra }: {
    method?: string;
    body?: unknown;
    token?: string | null;
    signal?: AbortSignal;
    headers?: Record<string, string>;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = { ...extra };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(API_BASE + path, { method, headers, body: JSON.stringify(body), signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "Can't reach the server. Check your connection and try again.");
  }
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw new ApiError(response.status, data?.error?.message ?? "The server didn't respond as expected.", data?.error?.issues);
  }
  return data;
}

/** How long to wait on a poor connection before showing the saved copy. */
const PATIENCE_MS = 5000;

/** Reads from the server, or from the copy saved on this device when the server can't be reached. */
async function read<T>(path: string, fromCopy: (recipes: Recipe[]) => T | undefined, signal?: AbortSignal): Promise<T> {
  const copy = await readSavedCopy();
  const saved = (copy && fromCopy(copy)) ?? undefined;
  if (saved === undefined) return request<T>(path, { signal });

  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort);
  const timer = setTimeout(abort, PATIENCE_MS);
  try {
    const fresh = await request<T>(path, { signal: controller.signal });
    setUsingSavedCopy(false);
    return fresh;
  } catch (error) {
    if (signal?.aborted || (error instanceof ApiError && error.status !== 0)) throw error;
    setUsingSavedCopy(true);
    return saved;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
}

/** Saves every recipe on this device, for reading without a connection. */
export async function refreshSavedCopy() {
  try {
    await writeSavedCopy(await request<{ recipes: Recipe[] }>("/export"));
    setUsingSavedCopy(false);
  } catch {
    // The copy from last time stays.
  }
}

/** Keeps the saved copy in step after a change. */
async function write<T>(path: string, options: { method: string; body?: unknown; headers?: Record<string, string> }): Promise<T> {
  const result = await request<T>(path, options);
  void refreshSavedCopy();
  return result;
}

const recipePath = (slug: string) => `/recipes/${encodeURIComponent(slug)}`;

/** The only place the website knows about HTTP. */
export const api = {
  listRecipes(filter: { query: string; tags: string[] }, signal?: AbortSignal) {
    const params = new URLSearchParams(filter.tags.map((tag) => ["tag", tag]));
    if (filter.query.trim()) params.set("q", filter.query);
    return read<{ recipes: RecipeSummary[] }>(`/recipes?${params}`, (saved) => ({ recipes: filterRecipes(saved, filter) }), signal)
      .then((r) => r.recipes);
  },
  listTags: (signal?: AbortSignal) =>
    read<{ tags: TagCount[] }>("/tags", (saved) => ({ tags: countTags(saved) }), signal).then((r) => r.tags),
  getRecipe: (slug: string, signal?: AbortSignal) =>
    read<Recipe>(recipePath(slug), (saved) => saved.find((recipe) => recipe.slug === slug), signal),
  /** Never the saved copy: editing an old version would undo newer changes. */
  getRecipeToEdit: (slug: string, signal?: AbortSignal) => request<Recipe>(recipePath(slug), { signal }),
  createRecipe: (recipe: RecipeInput) => write<Recipe>("/recipes", { method: "POST", body: recipe }),
  /** Fails with status 412 if the recipe is no longer the version given. */
  replaceRecipe: (slug: string, recipe: RecipeInput, version?: string) =>
    write<Recipe>(recipePath(slug), { method: "PUT", body: recipe, headers: version ? { "If-Match": `"${version}"` } : {} }),
  deleteRecipe: (slug: string) => write<void>(recipePath(slug), { method: "DELETE" }),
  /** Null for a recipe that never existed. */
  getHistory: (slug: string, signal?: AbortSignal) =>
    request<RecipeHistory>(`${recipePath(slug)}/history`, { signal }).catch((error) => {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }),
  /** Brings back the version from before an event in the recipe's history. */
  restoreRecipe: (slug: string, event: number) =>
    write<Recipe>(`${recipePath(slug)}/restore`, { method: "POST", body: { event } }),

  listUsers: (signal?: AbortSignal) => request<{ users: UserAccount[] }>("/users", { signal }).then((r) => r.users),
  createUser: (user: { name: string; role: Role }) =>
    request<{ user: SessionUser; code: string }>("/users", { method: "POST", body: user }),
  updateUser: (id: string, changes: { name?: string; role?: Role }) =>
    request<{ user: SessionUser }>(`/users/${id}`, { method: "PATCH", body: changes }),
  newUserCode: (id: string) => request<{ code: string }>(`/users/${id}/code`, { method: "POST" }),
  revokeUser: (id: string) => request<void>(`/users/${id}/code`, { method: "DELETE" }),
  listEvents({ actor, kind, before }: { actor: string; kind: EventKind | ""; before?: number }, signal?: AbortSignal) {
    const params = new URLSearchParams({ ...(actor && { actor }), ...(kind && { kind }), ...(before && { before: String(before) }) });
    return request<{ events: LogEvent[]; more: boolean }>(`/events?${params}`, { signal });
  },
};

/** Signs in with a code, or throws if it isn't right. */
export async function signIn(token: string) {
  const { user } = await request<{ user: SessionUser }>("/session", { method: "POST", token });
  setSession({ token, user });
}

/** Picks up a changed name or role, and signs out when the code no longer works. */
export async function refreshSession() {
  const token = getToken();
  if (token === null) return;
  try {
    const { user } = await request<{ user: SessionUser }>("/session", { token });
    if (getToken() === token) setSession({ token, user });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && getToken() === token) setSession(null);
  }
}
