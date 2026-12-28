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

/** To support a new unit, add a row here. Everything else reads this table. */
export const UNITS = [
  { id: "tsp", kind: "volume", system: "shared", toBase: 4.92892, one: "tsp", many: "tsp", aliases: ["teaspoon", "teaspoons", "tsps"] },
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

const byName = new Map<string, Unit & { id: UnitId }>();
for (const unit of UNITS) {
  for (const name of [unit.id, ...unit.aliases]) byName.set(name, unit);
}

/** Finds a convertible unit by id or alias. Returns null for "clove", "can", etc. */
export function findUnit(raw: string | null | undefined) {
  if (!raw) return null;
  const name = raw.trim().replace(/\.$/, "").replace(/\s+/g, " ");
  // The one case-sensitive cooking convention: T is tablespoon, t is teaspoon.
  if (name === "T") return byName.get("tbsp")!;
  if (name === "t") return byName.get("tsp")!;
  return byName.get(name.toLowerCase()) ?? null;
}

/** "Tablespoons" -> "tbsp"; units we can't convert are kept as written. */
export function normalizeUnit(raw: string): string {
  return findUnit(raw)?.id ?? findCountUnit(raw.trim()) ?? raw.trim().replace(/\s+/g, " ");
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

/** Units worth recognising in free text although they cannot be converted. */
export const COUNT_UNITS = [
  "pinch", "dash", "handful", "clove", "slice", "piece", "can", "tin", "jar", "packet",
  "package", "bag", "bunch", "sprig", "stalk", "stick", "head", "sheet", "drop", "knob",
];

const plural = (unit: string) => (/(ch|sh)$/.test(unit) ? `${unit}es` : `${unit}s`);
const countUnits = new Map(COUNT_UNITS.flatMap((unit) => [[unit, unit], [plural(unit), unit]]));

/** "Cloves" -> "clove"; undefined when it isn't a known count unit. */
export const findCountUnit = (raw: string): string | undefined => countUnits.get(raw.toLowerCase());

/** The label to print next to an amount: "1 cup", "2 cups", "3 cloves", "2 sachet". */
export function unitLabel(raw: string, amount: number): string {
  const unit = findUnit(raw);
  if (unit) return amount > 1 ? unit.many : unit.one;
  const count = findCountUnit(raw);
  if (!count) return raw;
  return amount > 1 ? plural(count) : count;
}
