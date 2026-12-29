import { type Language, LANGUAGE_IDS } from "./language.ts";
import { formatFraction, formatDecimal } from "./quantity.ts";
import type { Ingredient, Recipe } from "./recipe.ts";
import { unitLabel } from "./units.ts";

/** What changed in one field. Both lists are empty when lines only moved. */
export interface RecipeChange {
  field: string;
  /** Set for text, which exists once per language. */
  language?: Language;
  removed: string[];
  added: string[];
}

type Lines = Map<string, { field: string; language?: Language; lines: string[] }>;

const inSection = (section: string | null | undefined, text: string) => (section ? `[${section}] ${text}` : text);

function amountLine({ quantity, quantityMax, unit, name, note, section }: Ingredient, language: Language): string {
  const number = (value: number) => formatFraction(value, 1e-9) ?? formatDecimal(value);
  const amount = quantity === null ? "" : number(quantity) + (quantityMax === null ? "" : `-${number(quantityMax)}`);
  const label = unit && unitLabel(unit, quantityMax ?? quantity ?? 1, language);
  return inSection(section, [amount, label, note ? `${name}, ${note}` : name].filter(Boolean).join(" "));
}

/** A recipe as lines of text per field, which is what gets compared. */
function toLines(recipe: Recipe | null): Lines {
  const result: Lines = new Map();
  if (!recipe) return result;
  const put = (field: string, values: (string | number | null | undefined)[], language?: Language) => {
    const lines = values.filter((value) => value !== null && value !== undefined && value !== "").map(String);
    if (lines.length) result.set(`${field} ${language ?? ""}`, { field, ...(language && { language }), lines });
  };
  for (const field of ["language", "imageUrl", "source", "servings", "prepMinutes", "cookMinutes"] as const) put(field, [recipe[field]]);
  put("tags", recipe.tags);
  for (const id of LANGUAGE_IDS) {
    const own = id === recipe.language;
    const text = own ? recipe : recipe.translations[id];
    if (!text) continue;
    for (const field of ["title", "description", "servingsUnit", "notes"] as const) put(field, [text[field]], id);
    put(
      "ingredients",
      own
        ? recipe.ingredients.map((ingredient) => amountLine(ingredient, id))
        : text.ingredients.map(({ name, note, section }) => {
            const line = [name, note].filter(Boolean).join(", ");
            return line && inSection(section, line);
          }),
      id,
    );
    put("steps", text.steps.map((step) => step.text && inSection(step.section, step.text)), id);
  }
  return result;
}

/** The lines of `from` that `other` doesn't have, counting repeats. */
function missing(from: string[], other: string[]): string[] {
  const left = [...other];
  return from.filter((line) => {
    const index = left.indexOf(line);
    if (index === -1) return true;
    left.splice(index, 1);
    return false;
  });
}

/** Lists what differs between two versions of a recipe, field by field. */
export function recipeChanges(before: Recipe | null, after: Recipe | null): RecipeChange[] {
  const [old, next] = [toLines(before), toLines(after)];
  return [...new Set([...old.keys(), ...next.keys()])].flatMap((key) => {
    const { field, language } = (next.get(key) ?? old.get(key))!;
    const [was, is] = [old.get(key)?.lines ?? [], next.get(key)?.lines ?? []];
    if (was.length === is.length && was.every((line, index) => line === is[index])) return [];
    return [{ field, ...(language && { language }), removed: missing(was, is), added: missing(is, was) }];
  });
}
