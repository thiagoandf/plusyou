import { fold, type Language, type Recipe, type RecipeSummary, type TagCount } from "@plusyou/core";
import type { RecipeFilter, RecipeStore } from "./types.ts";

interface SummaryRow {
  slug: string;
  title: string;
  description: string | null;
  image_url: string | null;
  source: string | null;
  servings: number | null;
  servings_unit: string | null;
  prep_minutes: number | null;
  cook_minutes: number | null;
  created_at: string;
  updated_at: string;
  language: Language;
  translations: string;
  tags: string;
}

interface RecipeRow extends SummaryRow {
  ingredients: string;
  steps: string;
  notes: string | null;
}

const SUMMARY_COLUMNS = `
  slug, title, description, image_url, source, servings, servings_unit,
  prep_minutes, cook_minutes, created_at, updated_at, language, translations,
  (SELECT json_group_array(tag) FROM (SELECT tag FROM recipe_tags WHERE recipe_slug = slug ORDER BY tag)) AS tags`;
const ALL_COLUMNS = `${SUMMARY_COLUMNS}, ingredients, steps, notes`;

const INSERT = `
  INSERT INTO recipes (slug, title, description, image_url, source, servings, servings_unit,
    prep_minutes, cook_minutes, ingredients, steps, notes, search_text, created_at, updated_at,
    language, translations)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

const UPSERT = `${INSERT}
  ON CONFLICT (slug) DO UPDATE SET
    title = excluded.title, description = excluded.description, image_url = excluded.image_url,
    source = excluded.source, servings = excluded.servings, servings_unit = excluded.servings_unit,
    prep_minutes = excluded.prep_minutes, cook_minutes = excluded.cook_minutes,
    ingredients = excluded.ingredients, steps = excluded.steps, notes = excluded.notes,
    search_text = excluded.search_text, updated_at = excluded.updated_at,
    language = excluded.language, translations = excluded.translations`;

const readTranslations = (row: SummaryRow): Recipe["translations"] => JSON.parse(row.translations);

const toSummary = (row: SummaryRow): RecipeSummary => ({
  slug: row.slug,
  title: row.title,
  description: row.description,
  imageUrl: row.image_url,
  source: row.source,
  servings: row.servings,
  servingsUnit: row.servings_unit,
  prepMinutes: row.prep_minutes,
  cookMinutes: row.cook_minutes,
  tags: JSON.parse(row.tags),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  language: row.language,
  translations: Object.fromEntries(
    Object.entries(readTranslations(row)).map(([language, { title, description, servingsUnit }]) => [
      language,
      { title, description, servingsUnit },
    ]),
  ),
});

const toRecipe = (row: RecipeRow): Recipe => ({
  ...toSummary(row),
  ingredients: JSON.parse(row.ingredients),
  steps: JSON.parse(row.steps),
  notes: row.notes,
  translations: readTranslations(row),
});

const searchText = (recipe: Recipe) =>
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

export class D1RecipeStore implements RecipeStore {
  constructor(private readonly db: D1Database) {}

  async list({ query = "", tags = [] }: RecipeFilter): Promise<RecipeSummary[]> {
    const conditions: string[] = [];
    const params: unknown[] = [];
    // Word lists travel as one JSON parameter, so their length can't hit D1's
    // bound-parameter limit. instr() is used because D1 caps LIKE patterns at 50 bytes.
    const words = fold(query).split(" ").filter(Boolean);
    if (words.length) {
      conditions.push("NOT EXISTS (SELECT 1 FROM json_each(?) WHERE instr(search_text, value) = 0)");
      params.push(JSON.stringify(words));
    }
    if (tags.length) {
      conditions.push(`NOT EXISTS (SELECT 1 FROM json_each(?) WHERE value NOT IN
        (SELECT tag FROM recipe_tags WHERE recipe_slug = slug))`);
      params.push(JSON.stringify(tags));
    }
    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const { results } = await this.db
      .prepare(`SELECT ${SUMMARY_COLUMNS} FROM recipes ${where} ORDER BY title COLLATE NOCASE, slug`)
      .bind(...params)
      .all<SummaryRow>();
    return results.map(toSummary);
  }

  async get(slug: string): Promise<Recipe | null> {
    const row = await this.db
      .prepare(`SELECT ${ALL_COLUMNS} FROM recipes WHERE slug = ?`)
      .bind(slug)
      .first<RecipeRow>();
    return row && toRecipe(row);
  }

  async insert(recipe: Recipe): Promise<boolean> {
    try {
      await this.write(INSERT, recipe);
      return true;
    } catch (error) {
      if (String(error).includes("UNIQUE constraint failed: recipes.slug")) return false;
      throw error;
    }
  }

  async save(recipe: Recipe): Promise<void> {
    await this.write(UPSERT, recipe);
  }

  async delete(slug: string): Promise<boolean> {
    const [, removed] = await this.db.batch([
      this.db.prepare("DELETE FROM recipe_tags WHERE recipe_slug = ?").bind(slug),
      this.db.prepare("DELETE FROM recipes WHERE slug = ? RETURNING slug").bind(slug),
    ]);
    return removed!.results.length > 0;
  }

  async listTags(): Promise<TagCount[]> {
    const { results } = await this.db
      .prepare("SELECT tag, count(*) AS count FROM recipe_tags GROUP BY tag ORDER BY tag")
      .all<TagCount>();
    return results;
  }

  async exportAll(): Promise<Recipe[]> {
    const { results } = await this.db
      .prepare(`SELECT ${ALL_COLUMNS} FROM recipes ORDER BY slug`)
      .all<RecipeRow>();
    return results.map(toRecipe);
  }

  /** D1 runs a batch as one transaction, so a recipe and its tags change together. */
  private async write(sql: string, recipe: Recipe): Promise<void> {
    await this.db.batch([
      this.db.prepare(sql).bind(
        recipe.slug, recipe.title, recipe.description, recipe.imageUrl, recipe.source,
        recipe.servings, recipe.servingsUnit, recipe.prepMinutes, recipe.cookMinutes,
        JSON.stringify(recipe.ingredients), JSON.stringify(recipe.steps), recipe.notes,
        searchText(recipe), recipe.createdAt, recipe.updatedAt,
        recipe.language, JSON.stringify(recipe.translations),
      ),
      this.db.prepare("DELETE FROM recipe_tags WHERE recipe_slug = ?").bind(recipe.slug),
      this.db
        .prepare("INSERT INTO recipe_tags (recipe_slug, tag) SELECT ?, value FROM json_each(?)")
        .bind(recipe.slug, JSON.stringify(recipe.tags)),
    ]);
  }
}
