import { type Density, findDensity } from "./densities.ts";
import { type Language, languageInfo } from "./language.ts";
import { formatDecimal, formatFraction } from "./quantity.ts";
import type { Ingredient } from "./recipe.ts";
import { convert, findUnit, unitLabel, UNITS, type Unit, type UnitId } from "./units.ts";

/** "original" shows the recipe as it was written. */
export type MeasureSystem = "original" | "metric" | "us";

export interface DisplayAmount {
  text: string;
  unit: string | null;
  /** True when a volume/weight conversion relied on a typical density. */
  approximate: boolean;
}

/** `unit` is a plain string so that stored recipes stay readable if the unit list changes. */
type Measured = Pick<Ingredient, "quantity" | "quantityMax" | "name"> & {
  unit: string | null;
  /** The name in every language, when the recipe has several. */
  names?: string[];
};

/** Looks the ingredient's weight up by any of its names. */
export function densityOf(ingredient: Pick<Measured, "name" | "names">): Density | null {
  for (const name of ingredient.names ?? [ingredient.name]) {
    const density = findDensity(name);
    if (density) return density;
  }
  return null;
}

const CONVERSION_TOLERANCE = 0.03;
const unit = (id: string) => findUnit(id)!;

function formatConverted(value: number, target: Unit): string {
  if (target.system !== "metric") {
    return formatFraction(value, CONVERSION_TOLERANCE) ?? formatDecimal(value);
  }
  if (target.toBase !== 1) return formatDecimal(value);
  // Nobody weighs out 236.6 g: round to what a kitchen scale or jug can show.
  if (value >= 200) return String(Math.round(value / 10) * 10);
  if (value >= 100) return String(Math.round(value / 5) * 5);
  if (value >= 10) return String(Math.round(value));
  return value >= 0.1 ? String(Number(value.toFixed(1))) : formatDecimal(value);
}

function formatWritten(value: number, target: Unit | null): string {
  return target?.system === "metric"
    ? formatDecimal(value)
    : (formatFraction(value) ?? formatDecimal(value));
}

/** Formats a value that was converted into the given unit, label included. */
export function formatMeasure(value: number, target: Unit): string {
  return `${formatConverted(value, target)} ${unitLabel(target.id, value)}`;
}

function pickVolumeUs(ml: number): Unit {
  if (ml < 14) return unit("tsp");
  if (ml < 58) return unit("tbsp");
  const cups = ml / unit("cup").toBase;
  const awkward = cups < 1 && !formatFraction(cups, CONVERSION_TOLERANCE);
  return unit(awkward ? "tbsp" : "cup");
}

/** Chooses the unit a cook in the given system would reach for. */
function pickUnit(from: Unit, quantity: number, density: Density | null, system: MeasureSystem): Unit {
  if (system === "original" || from.system === system || from.system === "shared") return from;
  const base = quantity * from.toBase;
  const weighed = density && !density.liquid ? density.gPerMl : null;

  if (system === "metric") {
    if (from.kind === "mass") return unit(base >= 1000 ? "kg" : "g");
    if (weighed) return unit(base * weighed >= 1000 ? "kg" : "g");
    return unit(base >= 1000 ? "l" : "ml");
  }
  if (from.kind === "volume") return pickVolumeUs(base);
  if (weighed) return pickVolumeUs(base / weighed);
  return unit(base >= unit("lb").toBase ? "lb" : "oz");
}

/** Works out what to show for an ingredient after scaling and unit conversion. */
export function displayAmount(
  ingredient: Measured,
  options: { factor?: number; system?: MeasureSystem; unit?: string | null; language?: Language } = {},
): DisplayAmount | null {
  const language = options.language ?? "en";
  if (ingredient.quantity === null) {
    return ingredient.unit ? { text: unitLabel(ingredient.unit, 1, language), unit: ingredient.unit, approximate: false } : null;
  }
  const factor = options.factor ?? 1;
  const low = ingredient.quantity * factor;
  const high = ingredient.quantityMax === null ? null : ingredient.quantityMax * factor;
  const from = findUnit(ingredient.unit);
  const range = (format: (value: number) => string) => {
    const local = (value: number) => format(value).replace(".", languageInfo(language).decimalMark);
    const [a, b] = [local(low), high === null ? null : local(high)];
    return b === null || a === b ? a : `${a}–${b}`;
  };
  const written = (): DisplayAmount => {
    const label = ingredient.unit && unitLabel(ingredient.unit, high ?? low, language);
    const number = range((value) => formatWritten(value, from));
    return { text: label ? `${number} ${label}` : number, unit: ingredient.unit, approximate: false };
  };
  if (!from) return written();

  const known = densityOf(ingredient);
  const target =
    findUnit(options.unit) ?? pickUnit(from, high ?? low, known, options.system ?? "original");
  const density = known?.gPerMl;
  const top = convert(high ?? low, from, target, density);
  if (target.id === from.id || top === null) return written();

  const number = range((value) => formatConverted(convert(value, from, target, density)!, target));
  return {
    text: `${number} ${unitLabel(target.id, top, language)}`,
    unit: target.id,
    approximate: from.kind !== target.kind,
  };
}

/** The span in which each unit is practical, so nobody is offered "90 tsp" or "0.02 kg". */
const PRACTICAL_RANGE: Record<string, [min: number, max: number]> = {
  tsp: [0.12, 12], tbsp: [0.5, 16], cup: [0.12, 40], "fl oz": [0.5, 64], ml: [1, 5000], l: [0.5, 100],
  g: [1, 5000], kg: [0.5, 100], oz: [0.25, 64], lb: [0.25, 100],
};

/** Every unit this amount can be shown in, practical or not. Empty for eggs, cloves, "to taste". */
export function convertibleUnits(ingredient: Measured): UnitId[] {
  const from = findUnit(ingredient.unit);
  if (!from || ingredient.quantity === null) return [];
  const crosses = densityOf(ingredient) !== null;
  return UNITS.filter((target) => crosses || target.kind === from.kind).map((target) => target.id);
}

/** Every sensible way to measure this ingredient, for picking a unit on the fly. */
export function equivalentAmounts(ingredient: Measured, factor = 1, language: Language = "en"): DisplayAmount[] {
  const from = findUnit(ingredient.unit);
  if (!from || ingredient.quantity === null) return [];
  const density = densityOf(ingredient)?.gPerMl;
  return UNITS.filter((target) => {
    if (target.id === from.id) return true;
    const range = PRACTICAL_RANGE[target.id];
    const value = convert(ingredient.quantity! * factor, from, target, density);
    // The margin keeps exact limits such as 16 tbsp in a cup despite rounding in the unit table.
    return range !== undefined && value !== null && value >= range[0] * 0.99 && value <= range[1] * 1.01;
  }).map((target) => displayAmount(ingredient, { factor, unit: target.id, language })!);
}
