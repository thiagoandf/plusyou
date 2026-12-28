import { readQuantity } from "./quantity.ts";
import type { Ingredient } from "./recipe.ts";
import { normalizeUnit, type RecipeUnit } from "./units.ts";

function readUnit(text: string): { unit: RecipeUnit | null; rest: string } {
  const words = text.split(/\s+/);
  for (const count of [3, 2, 1]) {
    if (words.length < count) continue;
    const unit = normalizeUnit(words.slice(0, count).join(" "));
    if (unit) return { unit, rest: words.slice(count).join(" ") };
  }
  return { unit: null, rest: text };
}

/** Turns "2 cups flour, sifted" or "2 xícaras de farinha, peneirada" into a structured ingredient. Returns null for blank lines. */
export function parseIngredientLine(line: string, section: string | null = null): Ingredient | null {
  const text = line.replace(/^\s*[-*•]\s+/, "").replace(/\s+/g, " ").trim();
  if (!text) return null;

  const article = /^(?:an?|uma?)\s+/i.exec(text);
  const articleUnit = article ? readUnit(text.slice(article[0].length)) : null;
  const amount = articleUnit?.unit
    ? { quantity: 1, quantityMax: null, rest: text.slice(article![0].length) }
    : readQuantity(text);

  // "2-inch piece of ginger": the number describes the item, it isn't an amount.
  const usable = amount && !/^[-–—/]/.test(amount.rest) ? amount : null;
  const { unit, rest } = usable ? readUnit(usable.rest.trim()) : { unit: null, rest: text };
  const body = usable ? rest.replace(/^(?:of|de|do|da)\s+/i, "") : text;

  const comma = body.indexOf(",");
  const name = (comma > 0 ? body.slice(0, comma) : body).trim();
  const note = comma > 0 ? body.slice(comma + 1).trim() : "";
  if (!name) {
    return { quantity: null, quantityMax: null, unit: null, name: text, note: null, section };
  }
  return {
    quantity: usable?.quantity ?? null,
    quantityMax: usable?.quantityMax ?? null,
    unit,
    name,
    note: note || null,
    section,
  };
}

/** Splits pasted text into items, treating lines that end in ":" as section headings. */
function withSections<T>(text: string, read: (line: string, section: string | null) => T | null): T[] {
  let section: string | null = null;
  const items: T[] = [];
  for (const line of text.split(/\r?\n/)) {
    const heading = /^([^:]+):$/.exec(line.trim());
    if (heading) {
      section = heading[1]!.trim();
      continue;
    }
    const item = read(line, section);
    if (item) items.push(item);
  }
  return items;
}

export const parseIngredientList = (text: string) => withSections(text, parseIngredientLine);

export const parseStepList = (text: string) =>
  withSections(text, (line, section) => {
    const step = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").trim();
    return step ? { text: step, section } : null;
  });
