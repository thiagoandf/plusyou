import type { Recipe, RecipeSummary, TagCount } from "./recipe.ts";
import { fold } from "./text.ts";

export interface RecipeFilter {
  /** Every word must appear somewhere in the recipe. */
  query?: string;
  /** Recipes must carry all of these tags. */
  tags?: string[];
}

export const searchWords = (query: string) => fold(query).split(" ").filter(Boolean);

/** Everything a search looks through, in every language the recipe has. */
export const searchText = (recipe: Recipe) =>
  fold(
    [
      recipe.source,
      ...recipe.tags,
      ...[recipe, ...Object.values(recipe.translations)].flatMap((text) => [
        text.title,
        text.description,
        text.notes,
        ...text.ingredients.map((ingredient) => ingredient.name),
      ]),
    ].join(" \n "),
  );

/** The same search the API does in its database, for recipes already in memory. */
export function filterRecipes(recipes: Recipe[], { query = "", tags = [] }: RecipeFilter): Recipe[] {
  const words = searchWords(query);
  return recipes.filter((recipe) => {
    if (!tags.every((tag) => recipe.tags.includes(tag))) return false;
    const text = words.length ? searchText(recipe) : "";
    return words.every((word) => text.includes(word));
  });
}

export function countTags(recipes: Pick<RecipeSummary, "tags">[]): TagCount[] {
  const counts = new Map<string, number>();
  for (const tag of recipes.flatMap((recipe) => recipe.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => (a.tag < b.tag ? -1 : 1));
}
