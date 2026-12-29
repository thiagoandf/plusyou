import {
  formatFraction,
  groupBySection,
  type Ingredient,
  type Language,
  LANGUAGE_IDS,
  languageInfo,
  type Recipe,
  type RecipeInput,
  type Step,
  type Translation,
} from "@plusyou/core";
import type { Messages } from "../i18n/index.ts";

/** A text in each language it has been written in. */
export type Texts = Partial<Record<Language, string>>;

/** The text in whichever language has one, to stand in for a missing translation. */
export const anyText = (texts: Texts) => LANGUAGE_IDS.map((id) => texts[id]?.trim()).find(Boolean) ?? "";

/** The form edits plain strings; these functions translate to and from a recipe. */
export type SectionRow = { id: number; kind: "section"; title: Texts };
export type IngredientRow = { id: number; kind: "item"; quantity: string; unit: string; name: Texts; note: Texts };
export type StepRow = { id: number; kind: "item"; text: Texts };

export interface FormState {
  /** The language of the original text. */
  language: Language;
  title: Texts;
  description: Texts;
  imageUrl: string;
  source: string;
  servings: string;
  servingsUnit: Texts;
  prepMinutes: string;
  cookMinutes: string;
  tags: string[];
  ingredients: (IngredientRow | SectionRow)[];
  steps: (StepRow | SectionRow)[];
  notes: Texts;
}

let lastId = 0;
export const nextId = () => ++lastId;

export const blankIngredient = (): IngredientRow => ({ id: nextId(), kind: "item", quantity: "", unit: "", name: {}, note: {} });
export const blankStep = (): StepRow => ({ id: nextId(), kind: "item", text: {} });
export const blankSection = (title: Texts = {}): SectionRow => ({ id: nextId(), kind: "section", title });

/** Uses fractions only when they are exact, so saving never changes an amount. */
const exact = (value: number) => formatFraction(value, 1e-9) ?? String(value);

type Translations = Recipe["translations"];

/** Collects one text in its original language and every translation. */
function texts(
  language: Language,
  original: string | null,
  translations: Translations,
  pick: (translation: Translation) => string | null | undefined,
): Texts {
  const result: Texts = original ? { [language]: original } : {};
  for (const id of LANGUAGE_IDS) {
    const text = translations[id] && pick(translations[id]);
    if (text) result[id] = text;
  }
  return result;
}

function toRows<T extends { section: string | null }, R>(
  items: T[],
  toRow: (item: T, index: number) => R,
  sectionTexts: (section: string | null, index: number) => Texts,
): (R | SectionRow)[] {
  let next = 0;
  return groupBySection(items).flatMap(({ section, items: group }, groupIndex) => {
    const first = next;
    next += group.length;
    return [
      ...(section !== null || groupIndex > 0 ? [blankSection(sectionTexts(section, first))] : []),
      ...group.map((item, index) => toRow(item, first + index)),
    ];
  });
}

export const ingredientRows = (items: Ingredient[], language: Language, translations: Translations = {}) =>
  toRows(
    items,
    (item, index): IngredientRow => ({
      id: nextId(),
      kind: "item",
      quantity:
        item.quantity === null
          ? ""
          : exact(item.quantity) + (item.quantityMax === null ? "" : `-${exact(item.quantityMax)}`),
      unit: item.unit ?? "",
      name: texts(language, item.name, translations, (t) => t.ingredients[index]?.name),
      note: texts(language, item.note, translations, (t) => t.ingredients[index]?.note),
    }),
    (section, index) => texts(language, section, translations, (t) => t.ingredients[index]?.section),
  );

export const stepRows = (items: Step[], language: Language, translations: Translations = {}) =>
  toRows(
    items,
    (item, index): StepRow => ({
      id: nextId(),
      kind: "item",
      text: texts(language, item.text, translations, (t) => t.steps[index]?.text),
    }),
    (section, index) => texts(language, section, translations, (t) => t.steps[index]?.section),
  );

export function toFormState(recipe: Recipe | undefined, initialLanguage: Language): FormState {
  const language = recipe?.language ?? initialLanguage;
  const translations = recipe?.translations ?? {};
  const field = (name: "title" | "description" | "servingsUnit" | "notes") =>
    texts(language, recipe?.[name] ?? null, translations, (t) => t[name]);
  return {
    language,
    title: field("title"),
    description: field("description"),
    imageUrl: recipe?.imageUrl ?? "",
    source: recipe?.source ?? "",
    servings: recipe?.servings?.toString() ?? "",
    servingsUnit: field("servingsUnit"),
    prepMinutes: recipe?.prepMinutes?.toString() ?? "",
    cookMinutes: recipe?.cookMinutes?.toString() ?? "",
    tags: recipe?.tags ?? [],
    ingredients: recipe?.ingredients.length ? ingredientRows(recipe.ingredients, language, translations) : [blankIngredient()],
    steps: recipe?.steps.length ? stepRows(recipe.steps, language, translations) : [blankStep()],
    notes: field("notes"),
  };
}

/** Applies a change to every translatable text in the form. */
function mapTexts(form: FormState, change: (texts: Texts) => Texts): FormState {
  const section = (row: SectionRow) => ({ ...row, title: change(row.title) });
  return {
    ...form,
    title: change(form.title),
    description: change(form.description),
    servingsUnit: change(form.servingsUnit),
    notes: change(form.notes),
    ingredients: form.ingredients.map((row) =>
      row.kind === "section" ? section(row) : { ...row, name: change(row.name), note: change(row.note) },
    ),
    steps: form.steps.map((row) => (row.kind === "section" ? section(row) : { ...row, text: change(row.text) })),
  };
}

/** The languages in which anything has been written. */
export function writtenLanguages(form: FormState): Language[] {
  const found = new Set<Language>();
  mapTexts(form, (texts) => {
    for (const id of LANGUAGE_IDS) if (texts[id]?.trim()) found.add(id);
    return texts;
  });
  return LANGUAGE_IDS.filter((id) => found.has(id));
}

/** Drops a language. Text that exists in no other language moves to `keep`, so nothing is lost. */
export function removeLanguage(form: FormState, language: Language, keep: Language): FormState {
  const next = mapTexts(form, ({ [language]: removed, ...rest }) =>
    removed?.trim() && !anyText(rest) ? { [keep]: removed } : rest,
  );
  return { ...next, language: form.language === language ? keep : form.language };
}

/** Pairs each item with the heading above it, leaving out rows with nothing in them. */
function withHeadings<R extends { kind: "item" }>(rows: (R | SectionRow)[], isBlank: (row: R) => boolean) {
  let section: Texts = {};
  const items: { row: R; section: Texts }[] = [];
  for (const row of rows) {
    if (row.kind === "section") section = row.title;
    else if (!isBlank(row)) items.push({ row, section });
  }
  return items;
}

const number = (text: string) => (text.trim() ? Number(text) : null);

export function toRecipeInput(form: FormState): RecipeInput {
  // The original is what readers see where a translation is missing, so it needs a title.
  const language = form.title[form.language]?.trim()
    ? form.language
    : (LANGUAGE_IDS.find((id) => form.title[id]?.trim()) ?? form.language);
  const ingredients = withHeadings<IngredientRow>(
    form.ingredients,
    ({ quantity, unit, name, note }) => ![quantity, unit, anyText(name), anyText(note)].some((text) => text.trim()),
  );
  const steps = withHeadings<StepRow>(form.steps, ({ text }) => !anyText(text));

  const inLanguage = (get: (texts: Texts) => string) => ({
    title: get(form.title),
    description: get(form.description),
    servingsUnit: get(form.servingsUnit),
    ingredients: ingredients.map(({ row, section }) => ({ name: get(row.name), note: get(row.note), section: get(section) })),
    steps: steps.map(({ row, section }) => ({ text: get(row.text), section: get(section) })),
    notes: get(form.notes),
  });
  const original = inLanguage((texts) => texts[language]?.trim() || anyText(texts));
  return {
    ...original,
    language,
    ingredients: original.ingredients.map((text, index) => {
      const { quantity, unit } = ingredients[index]!.row;
      return { quantity, unit, ...text };
    }),
    imageUrl: form.imageUrl,
    source: form.source,
    servings: number(form.servings),
    prepMinutes: number(form.prepMinutes),
    cookMinutes: number(form.cookMinutes),
    tags: form.tags,
    translations: Object.fromEntries(
      writtenLanguages(form)
        .filter((id) => id !== language)
        .map((id) => [id, inLanguage((texts) => texts[id] ?? "")]),
    ),
  };
}

const PART_NAMES: Record<string, (m: Messages) => string> = {
  language: (m) => m.form.originalLanguage, ingredients: (m) => m.ingredients, steps: (m) => m.method,
  title: (m) => m.form.title, description: (m) => m.form.description, imageUrl: (m) => m.form.photoLink,
  source: (m) => m.form.source, servings: (m) => m.form.yield, servingsUnit: (m) => m.form.yieldUnit,
  prepMinutes: (m) => m.form.prepMinutes, cookMinutes: (m) => m.form.cookMinutes, tags: (m) => m.tags,
  notes: (m) => m.notes, quantity: (m) => m.form.amount, unit: (m) => m.form.unit, name: (m) => m.form.ingredient,
  note: (m) => m.form.note, text: (m) => m.form.text, section: (m) => m.rows.sectionHeading,
};

export const fieldName = (field: string, m: Messages) => PART_NAMES[field]?.(m) ?? field;

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "ingredients.1.quantity" -> "Ingredient 2, amount"; "translations.en.title" -> "English: Title" */
export function describePath(path: string, m: Messages): string {
  const translation = /^translations\.([^.]+)\.(.+)$/.exec(path);
  const language = LANGUAGE_IDS.find((id) => id === translation?.[1]);
  if (translation && language) return `${languageInfo(language).label}: ${describePath(translation[2]!, m)}`;
  const [field = "", index, part = ""] = path.split(".");
  if ((field === "ingredients" || field === "steps") && index !== undefined) {
    const row = capitalize(m.rows[field === "steps" ? "step" : "ingredient"].numbered(Number(index) + 1));
    return part ? `${row}, ${(PART_NAMES[part]?.(m) ?? part).toLowerCase()}` : row;
  }
  return fieldName(field, m);
}
