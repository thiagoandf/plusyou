import type { Recipe, RecipeSummary, TagCount } from "@plusyou/core";

export interface RecipeFilter {
  /** Every word must appear somewhere in the recipe. */
  query?: string;
  /** Recipes must carry all of these tags. */
  tags?: string[];
}

/**
 * Everything the API needs from a database. To move off D1, implement this
 * interface and swap it in src/index.ts.
 */
export interface RecipeStore {
  list(filter: RecipeFilter): Promise<RecipeSummary[]>;
  get(slug: string): Promise<Recipe | null>;
  /** Returns false, changing nothing, when the slug is already taken. */
  insert(recipe: Recipe): Promise<boolean>;
  /** Creates or fully replaces. */
  save(recipe: Recipe): Promise<void>;
  /** Returns false when there was nothing to delete. */
  delete(slug: string): Promise<boolean>;
  listTags(): Promise<TagCount[]>;
  exportAll(): Promise<Recipe[]>;
}
