import type { Recipe, RecipeInput, RecipeSummary, TagCount } from "@plusyou/core";
import { API_BASE } from "../config.ts";
import { getToken } from "./session.ts";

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
  { method = "GET", body, token = getToken(), signal }: {
    method?: string;
    body?: unknown;
    token?: string | null;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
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

const recipePath = (slug: string) => `/recipes/${encodeURIComponent(slug)}`;

/** The only place the website knows about HTTP. */
export const api = {
  listRecipes(filter: { query: string; tags: string[] }, signal?: AbortSignal) {
    const params = new URLSearchParams(filter.tags.map((tag) => ["tag", tag]));
    if (filter.query.trim()) params.set("q", filter.query);
    return request<{ recipes: RecipeSummary[] }>(`/recipes?${params}`, { signal }).then((r) => r.recipes);
  },
  listTags: (signal?: AbortSignal) => request<{ tags: TagCount[] }>("/tags", { signal }).then((r) => r.tags),
  getRecipe: (slug: string, signal?: AbortSignal) => request<Recipe>(recipePath(slug), { signal }),
  createRecipe: (recipe: RecipeInput) => request<Recipe>("/recipes", { method: "POST", body: recipe }),
  replaceRecipe: (slug: string, recipe: RecipeInput) =>
    request<Recipe>(recipePath(slug), { method: "PUT", body: recipe }),
  deleteRecipe: (slug: string) => request<void>(recipePath(slug), { method: "DELETE" }),
  checkToken: (token: string) => request<void>("/session", { token }),
};
