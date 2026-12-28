import type { Language } from "./language.ts";
import { fold } from "./text.ts";
import { UNIT_NAMES } from "./unit-names.ts";

export type UnitKind = "volume" | "mass";
/** "shared" units (spoons) are used by metric and US cooks alike. */
export type UnitSystem = "us" | "metric" | "shared";

export interface Unit {
  id: string;
  kind: UnitKind;
  system: UnitSystem;
  /** Size in the base unit of its kind: millilitres or grams. */
  toBase: number;
  one: string;
  many: string;
  aliases: string[];
}

/** To support a new unit, add a row here and its name in other languages in unit-names.ts. */
export const UNITS = [
  { id: "tsp", kind: "volume", system: "shared", toBase: 4.92892, one: "tsp", many: "tsp", aliases: ["teaspoon", "teaspoons", "tsps"] },
  { id: "dessertspoon", kind: "volume", system: "shared", toBase: 10, one: "dessertspoon", many: "dessertspoons", aliases: ["dessertspoons", "dsp"] },
  { id: "tbsp", kind: "volume", system: "shared", toBase: 14.78676, one: "tbsp", many: "tbsp", aliases: ["tablespoon", "tablespoons", "tbsps", "tbs", "tb", "tbl"] },
  { id: "fl oz", kind: "volume", system: "us", toBase: 29.57353, one: "fl oz", many: "fl oz", aliases: ["floz", "fluid ounce", "fluid ounces", "fl. oz"] },
  { id: "cup", kind: "volume", system: "us", toBase: 236.58824, one: "cup", many: "cups", aliases: ["cups", "c"] },
  { id: "pint", kind: "volume", system: "us", toBase: 473.17647, one: "pint", many: "pints", aliases: ["pints", "pt"] },
  { id: "quart", kind: "volume", system: "us", toBase: 946.35295, one: "quart", many: "quarts", aliases: ["quarts", "qt"] },
  { id: "gallon", kind: "volume", system: "us", toBase: 3785.41178, one: "gallon", many: "gallons", aliases: ["gallons", "gal"] },
  { id: "ml", kind: "volume", system: "metric", toBase: 1, one: "ml", many: "ml", aliases: ["milliliter", "milliliters", "millilitre", "millilitres", "cc"] },
  { id: "dl", kind: "volume", system: "metric", toBase: 100, one: "dl", many: "dl", aliases: ["deciliter", "deciliters", "decilitre", "decilitres"] },
  { id: "l", kind: "volume", system: "metric", toBase: 1000, one: "l", many: "l", aliases: ["liter", "liters", "litre", "litres"] },
  { id: "g", kind: "mass", system: "metric", toBase: 1, one: "g", many: "g", aliases: ["gram", "grams", "gr", "gm"] },
  { id: "kg", kind: "mass", system: "metric", toBase: 1000, one: "kg", many: "kg", aliases: ["kilogram", "kilograms", "kilo", "kilos"] },
  { id: "oz", kind: "mass", system: "us", toBase: 28.34952, one: "oz", many: "oz", aliases: ["ounce", "ounces"] },
  { id: "lb", kind: "mass", system: "us", toBase: 453.59237, one: "lb", many: "lb", aliases: ["lbs", "pound", "pounds"] },
] as const satisfies readonly Unit[];

export type UnitId = (typeof UNITS)[number]["id"];

const byId = new Map<string, Unit & { id: UnitId }>(UNITS.map((unit) => [unit.id, unit]));

/** Finds a convertible unit by id or alias, in any language. Returns null for "clove", "can", etc. */
export function findUnit(raw: string | null | undefined) {
  if (!raw) return null;
  return byId.get(normalizeUnit(raw) ?? "") ?? null;
}

/** "Tablespoons" -> "tbsp", "dentes" -> "clove"; null when it isn't a unit recipes can use. */
export function normalizeUnit(raw: string): RecipeUnit | null {
  const name = raw.trim().replace(/\.$/, "");
  // The one case-sensitive cooking convention: T is tablespoon, t is teaspoon.
  if (name === "T") return "tbsp";
  if (name === "t") return "tsp";
  return unitByName.get(fold(name)) ?? null;
}

/**
 * Converts between units. Crossing between volume and mass needs a density in
 * g/ml; without one the result is null.
 */
export function convert(value: number, from: Unit, to: Unit, density?: number | null): number | null {
  if (from.kind === to.kind) return (value * from.toBase) / to.toBase;
  if (!density) return null;
  const base = value * from.toBase;
  return (from.kind === "volume" ? base * density : base / density) / to.toBase;
}

/** Units a recipe can use that have no fixed size, so they are never converted. */
export const COUNT_UNITS = [
  "pinch", "dash", "drop", "drizzle", "handful", "knob", "scoop", "clove", "slice", "piece", "fillet",
  "bunch", "sprig", "stalk", "leaf", "stick", "head", "ear", "sheet", "cube",
  "glass", "can", "tin", "jar", "bottle", "packet", "sachet", "package", "box", "bag",
] as const;

export type CountUnit = (typeof COUNT_UNITS)[number];
export type RecipeUnit = UnitId | CountUnit;

/** Every unit an ingredient may have. The recipe schema accepts nothing else. */
export const RECIPE_UNITS: readonly RecipeUnit[] = [...UNITS.map((unit) => unit.id), ...COUNT_UNITS];

const plural = (unit: string) =>
  unit === "leaf" ? "leaves" : /(ch|sh|x|ss)$/.test(unit) ? `${unit}es` : `${unit}s`;

const unitByName = new Map<string, RecipeUnit>();
const addNames = (id: RecipeUnit, names: readonly string[]) => {
  // The first unit to claim a name keeps it, so English wins and "lata" is a can, not a tin.
  for (const name of names.map(fold)) if (!unitByName.has(name)) unitByName.set(name, id);
};
for (const unit of UNITS) addNames(unit.id, [unit.id, ...unit.aliases]);
for (const unit of COUNT_UNITS) addNames(unit, [unit, plural(unit)]);
for (const names of Object.values(UNIT_NAMES)) for (const id of RECIPE_UNITS) addNames(id, names[id]);

/** The label to print next to an amount: "1 cup", "2 cups", "3 cloves", "3 dentes". */
export function unitLabel(raw: string, amount: number, language: Language = "en"): string {
  const id = normalizeUnit(raw);
  if (!id) return raw;
  if (language !== "en") return UNIT_NAMES[language][id][amount > 1 ? 1 : 0];
  const unit = byId.get(id);
  if (unit) return amount > 1 ? unit.many : unit.one;
  return amount > 1 ? plural(id) : id;
}
