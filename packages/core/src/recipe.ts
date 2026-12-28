import { z } from "zod";
import { parseQuantity } from "./quantity.ts";
import { normalizeTag } from "./tags.ts";
import { normalizeUnit } from "./units.ts";

/**
 * The recipe format. This file is the contract shared by the API, the website
 * and any agent that writes recipes; GET /api/schema serves it as JSON Schema.
 */

const optionalText = (max: number) =>
  z.string().trim().max(max).nullish().transform((value) => value || null);

const isHttpUrl = (value: string) => {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
};

const minutes = z.number().int().min(0).max(100_000).nullish().transform((value) => value ?? null);

const section = optionalText(120).describe(
  'Heading this item belongs under, e.g. "For the sauce". Repeat it on every item in the section.',
);

export const ingredientInput = z
  .strictObject({
    quantity: z
      .union([z.number().nonnegative().max(1_000_000), z.string().max(40)])
      .nullish()
      .describe('A number, or text such as "1 1/2", "½" or "2-3". Omit for "to taste".'),
    quantityMax: z
      .number()
      .nonnegative()
      .max(1_000_000)
      .nullish()
      .describe("Upper end of a range. Not needed when quantity is text."),
    unit: z
      .string()
      .trim()
      .max(40)
      .nullish()
      .describe('"cup", "tbsp", "g"... or any other word, e.g. "clove". Omit for counted items like eggs.'),
    name: z.string().trim().min(1).max(200).describe('Just the ingredient, e.g. "unsalted butter".'),
    note: optionalText(300).describe('Preparation or remarks, e.g. "softened".'),
    section,
  })
  .transform(({ quantity, quantityMax, unit, ...rest }, ctx) => {
    let amount = { quantity: null as number | null, quantityMax: quantityMax ?? null };
    if (typeof quantity === "number") {
      amount.quantity = quantity;
    } else if (quantity?.trim()) {
      const parsed = parseQuantity(quantity);
      if (!parsed) {
        ctx.addIssue({ code: "custom", path: ["quantity"], message: `Cannot read "${quantity}" as an amount` });
        return z.NEVER;
      }
      amount = { quantity: parsed.quantity, quantityMax: parsed.quantityMax ?? amount.quantityMax };
    }
    if (amount.quantityMax !== null && (amount.quantity === null || amount.quantityMax < amount.quantity)) {
      ctx.addIssue({ code: "custom", path: ["quantityMax"], message: "Must be at least quantity" });
      return z.NEVER;
    }
    if (amount.quantityMax === amount.quantity) amount.quantityMax = null;
    return { ...amount, unit: unit ? normalizeUnit(unit) : null, ...rest };
  });

export const stepInput = z.strictObject({
  text: z.string().trim().min(1).max(5000),
  section,
});

export const recipeInput = z.strictObject({
  title: z.string().trim().min(1).max(200),
  description: optionalText(2000).describe("One or two sentences shown in the recipe list."),
  imageUrl: z
    .string()
    .trim()
    .max(2000)
    .refine((value) => value === "" || isHttpUrl(value), "Must be an http(s) URL")
    .nullish()
    .transform((value) => value || null),
  source: optionalText(500).describe('Where it came from: a URL, a book, or "Grandma\'s notebook".'),
  servings: z.number().positive().max(10_000).nullish().transform((value) => value ?? null),
  servingsUnit: optionalText(40).describe('What servings counts, e.g. "cookies". Defaults to servings.'),
  prepMinutes: minutes,
  cookMinutes: minutes,
  tags: z
    .array(z.string().max(60))
    .max(30)
    .default([])
    .transform((tags) => [...new Set(tags.map(normalizeTag).filter(Boolean))].sort())
    .describe('Lowercased. An optional "group:" prefix groups tags in the UI, e.g. "cuisine:thai".'),
  ingredients: z.array(ingredientInput).max(200).default([]),
  steps: z.array(stepInput).max(200).default([]),
  notes: optionalText(10_000),
});

export type RecipeInput = z.input<typeof recipeInput>;
export type RecipeData = z.output<typeof recipeInput>;
export type Ingredient = z.output<typeof ingredientInput>;
export type Step = z.output<typeof stepInput>;

export interface Recipe extends RecipeData {
  /** Identifies the recipe in URLs. It stays the same when the title changes. */
  slug: string;
  createdAt: string;
  updatedAt: string;
}

export type RecipeSummary = Omit<Recipe, "ingredients" | "steps" | "notes">;

export interface TagCount {
  tag: string;
  count: number;
}

export const recipeJsonSchema = () => z.toJSONSchema(recipeInput, { io: "input" });

/** Groups consecutive items that share a section heading, for display. */
export function groupBySection<T extends { section: string | null }>(
  items: readonly T[],
): { section: string | null; items: T[] }[] {
  const groups: { section: string | null; items: T[] }[] = [];
  for (const item of items) {
    const last = groups.at(-1);
    if (last && last.section === item.section) last.items.push(item);
    else groups.push({ section: item.section, items: [item] });
  }
  return groups;
}
