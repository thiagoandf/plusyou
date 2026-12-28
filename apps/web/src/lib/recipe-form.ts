import {
  formatFraction,
  groupBySection,
  type Ingredient,
  type Recipe,
  type RecipeInput,
  type Step,
} from "@plusyou/core";

/** The form edits plain strings; these functions translate to and from a recipe. */
export type SectionRow = { id: number; kind: "section"; title: string };
export type IngredientRow = { id: number; kind: "item"; quantity: string; unit: string; name: string; note: string };
export type StepRow = { id: number; kind: "item"; text: string };

export interface FormState {
  title: string;
  description: string;
  imageUrl: string;
  source: string;
  servings: string;
  servingsUnit: string;
  prepMinutes: string;
  cookMinutes: string;
  tags: string[];
  ingredients: (IngredientRow | SectionRow)[];
  steps: (StepRow | SectionRow)[];
  notes: string;
}

let lastId = 0;
export const nextId = () => ++lastId;

export const blankIngredient = (): IngredientRow => ({ id: nextId(), kind: "item", quantity: "", unit: "", name: "", note: "" });
export const blankStep = (): StepRow => ({ id: nextId(), kind: "item", text: "" });
export const blankSection = (title = ""): SectionRow => ({ id: nextId(), kind: "section", title });

/** Uses fractions only when they are exact, so saving never changes an amount. */
const exact = (value: number) => formatFraction(value, 1e-9) ?? String(value);

function toRows<T extends { section: string | null }, R>(items: T[], toRow: (item: T) => R): (R | SectionRow)[] {
  return groupBySection(items).flatMap(({ section, items: group }, index) => [
    ...(section !== null || index > 0 ? [blankSection(section ?? "")] : []),
    ...group.map(toRow),
  ]);
}

export const ingredientRows = (items: Ingredient[]) =>
  toRows(items, (item): IngredientRow => ({
    id: nextId(),
    kind: "item",
    quantity:
      item.quantity === null
        ? ""
        : exact(item.quantity) + (item.quantityMax === null ? "" : `-${exact(item.quantityMax)}`),
    unit: item.unit ?? "",
    name: item.name,
    note: item.note ?? "",
  }));

export const stepRows = (items: Step[]) =>
  toRows(items, (item): StepRow => ({ id: nextId(), kind: "item", text: item.text }));

export function toFormState(recipe?: Recipe): FormState {
  return {
    title: recipe?.title ?? "",
    description: recipe?.description ?? "",
    imageUrl: recipe?.imageUrl ?? "",
    source: recipe?.source ?? "",
    servings: recipe?.servings?.toString() ?? "",
    servingsUnit: recipe?.servingsUnit ?? "",
    prepMinutes: recipe?.prepMinutes?.toString() ?? "",
    cookMinutes: recipe?.cookMinutes?.toString() ?? "",
    tags: recipe?.tags ?? [],
    ingredients: recipe?.ingredients.length ? ingredientRows(recipe.ingredients) : [blankIngredient()],
    steps: recipe?.steps.length ? stepRows(recipe.steps) : [blankStep()],
    notes: recipe?.notes ?? "",
  };
}

function fromRows<R extends { kind: "item" }, T>(
  rows: (R | SectionRow)[],
  toItem: (row: R, section: string | null) => T | null,
): T[] {
  let section: string | null = null;
  const items: T[] = [];
  for (const row of rows) {
    if (row.kind === "section") {
      section = row.title.trim() || null;
      continue;
    }
    const item = toItem(row, section);
    if (item) items.push(item);
  }
  return items;
}

const number = (text: string) => (text.trim() ? Number(text) : null);

export function toRecipeInput(form: FormState): RecipeInput {
  return {
    title: form.title,
    description: form.description,
    imageUrl: form.imageUrl,
    source: form.source,
    servings: number(form.servings),
    servingsUnit: form.servingsUnit,
    prepMinutes: number(form.prepMinutes),
    cookMinutes: number(form.cookMinutes),
    tags: form.tags,
    ingredients: fromRows(form.ingredients, ({ quantity, unit, name, note }: IngredientRow, section) =>
      [quantity, unit, name, note].some((field) => field.trim()) ? { quantity, unit, name, note, section } : null,
    ),
    steps: fromRows(form.steps, ({ text }: StepRow, section) => (text.trim() ? { text, section } : null)),
    notes: form.notes,
  };
}

const FIELD_NAMES: Record<string, string> = {
  title: "Title", description: "Description", imageUrl: "Photo link", source: "Source",
  servings: "Yield", servingsUnit: "Yield unit", prepMinutes: "Prep time", cookMinutes: "Cook time",
  tags: "Tags", notes: "Notes", quantity: "amount", unit: "unit", name: "name", note: "note",
  text: "text", section: "section",
};

/** "ingredients.1.quantity" -> "Ingredient 2, amount" */
export function describePath(path: string): string {
  const [field = "", index, part = ""] = path.split(".");
  if ((field === "ingredients" || field === "steps") && index !== undefined) {
    const label = `${field === "steps" ? "Step" : "Ingredient"} ${Number(index) + 1}`;
    return part ? `${label}, ${FIELD_NAMES[part] ?? part}` : label;
  }
  return FIELD_NAMES[field] ?? field;
}
