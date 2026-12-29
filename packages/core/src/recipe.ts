import { z } from "zod";
import { type Language, LANGUAGE_IDS } from "./language.ts";
import { parseQuantity } from "./quantity.ts";
import { normalizeTag } from "./tags.ts";
import { normalizeUnit, RECIPE_UNITS } from "./units.ts";

/**
 * The recipe format. This file is the contract shared by the API, the website
 * and any agent that writes recipes; GET /api/schema serves it as JSON Schema.
 */

// Zod can compile validators with `new Function`, which Workers and the website's security policy both forbid.
z.config({ jitless: true });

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

/** A closed set. Aliases such as "Tablespoons" are accepted and stored as "tbsp". */
const recipeUnit = z.preprocess(
  (value) => (typeof value === "string" ? (value.trim() ? (normalizeUnit(value) ?? value) : null) : value),
  z
    .enum(RECIPE_UNITS, {
      error: ({ input }) =>
        `${JSON.stringify(input)} is not a known unit. Use one listed by GET /api/units, or leave the unit out and put the wording in the note`,
    })
    .nullable(),
);

const section = optionalText(120).describe(
  'Heading this item belongs under, e.g. "For the sauce". Repeat it on every item in the section.',
);

export const ingredientInput = z
  .strictObject({
    quantity: z
      .union([z.number().nonnegative().max(1_000_000), z.string().max(40)])
      // Checked here, not in the transform below, so it's reported along with every other mistake.
      .superRefine((value, ctx) => {
        if (typeof value === "string" && value.trim() && !parseQuantity(value)) {
          ctx.addIssue({ code: "custom", message: `Cannot read "${value}" as an amount` });
        }
      })
      .nullish()
      .describe('A number, or text such as "1 1/2", "½" or "2-3". Omit for "to taste".'),
    quantityMax: z
      .number()
      .nonnegative()
      .max(1_000_000)
      .nullish()
      .describe("Upper end of a range. Not needed when quantity is text."),
    unit: recipeUnit
      .nullish()
      .describe("One of the listed units. Omit for counted items like eggs."),
    name: z.string().trim().min(1).max(200).describe('Just the ingredient, e.g. "unsalted butter".'),
    note: optionalText(300).describe('Preparation or remarks, e.g. "softened".'),
    section,
  })
  .transform(({ quantity, quantityMax, unit, ...rest }, ctx) => {
    let amount = { quantity: null as number | null, quantityMax: quantityMax ?? null };
    if (typeof quantity === "number") {
      amount.quantity = quantity;
    } else if (quantity?.trim()) {
      const parsed = parseQuantity(quantity)!;
      amount = { quantity: parsed.quantity, quantityMax: parsed.quantityMax ?? amount.quantityMax };
    }
    if (amount.quantityMax !== null && (amount.quantity === null || amount.quantityMax < amount.quantity)) {
      ctx.addIssue({ code: "custom", path: ["quantityMax"], message: "Must be at least quantity" });
      return z.NEVER;
    }
    if (amount.quantityMax === amount.quantity) amount.quantityMax = null;
    return { ...amount, unit: unit ?? null, ...rest };
  });

export const stepInput = z.strictObject({
  text: z.string().trim().min(1).max(5000),
  section,
});

const title = z.string().trim().min(1, "Can't be empty").max(200);
const language = z.enum(LANGUAGE_IDS);

/**
 * A recipe's text in another language. Amounts, units, times and tags are not
 * repeated here, so the versions can't disagree about them.
 */
export const translationInput = z.strictObject({
  title,
  description: optionalText(2000),
  servingsUnit: optionalText(40),
  ingredients: z
    .array(z.strictObject({ name: optionalText(200), note: optionalText(300), section: optionalText(120) }))
    .max(200)
    .default([])
    .describe("One entry per ingredient of the recipe, in the same order. A missing or null text shows the original."),
  steps: z
    .array(z.strictObject({ text: optionalText(5000), section: optionalText(120) }))
    .max(200)
    .default([])
    .describe("One entry per step of the recipe, in the same order."),
  notes: optionalText(10_000),
});

const recipeFields = z.strictObject({
  language: language.default("en").describe("The language of the text outside `translations`, normally the one it was written in."),
  title,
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
  translations: z
    .partialRecord(language, translationInput)
    .default({})
    .describe("The same recipe in other languages, by language."),
});

export const recipeInput = recipeFields.superRefine((recipe, ctx) => {
  for (const [id, translation] of Object.entries(recipe.translations)) {
    const report = (path: string[], message: string) =>
      ctx.addIssue({ code: "custom", path: ["translations", id, ...path], message });
    if (id === recipe.language) report([], "This is the recipe's own language, so it can't also be a translation");
    for (const list of ["ingredients", "steps"] as const) {
      const [have, want] = [translation[list].length, recipe[list].length];
      if (have !== want) report([list], `Has ${have} entries but the recipe has ${want}. They must match one to one`);
    }
  }
});

export type RecipeInput = z.input<typeof recipeInput>;
export type RecipeData = z.output<typeof recipeInput>;
export type Ingredient = z.output<typeof ingredientInput>;
export type Step = z.output<typeof stepInput>;
export type Translation = z.output<typeof translationInput>;

export interface Recipe extends RecipeData {
  /** Identifies the recipe in URLs. It stays the same when the title changes. */
  slug: string;
  createdAt: string;
  updatedAt: string;
}

export type RecipeSummary = Omit<Recipe, "ingredients" | "steps" | "notes" | "translations"> & {
  translations: Partial<Record<Language, Pick<Translation, "title" | "description" | "servingsUnit">>>;
};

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
