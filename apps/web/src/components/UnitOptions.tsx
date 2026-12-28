import { COUNT_UNITS, type Language, type RecipeUnit, unitLabel, UNITS } from "@plusyou/core";

const GROUPS: { label: string; units: readonly RecipeUnit[]; amount: number }[] = [
  { label: "Volume", units: UNITS.filter((unit) => unit.kind === "volume").map((unit) => unit.id), amount: 2 },
  { label: "Weight", units: UNITS.filter((unit) => unit.kind === "mass").map((unit) => unit.id), amount: 2 },
  { label: "Count", units: COUNT_UNITS, amount: 1 },
];

/** The given units as grouped options, for use inside a <select>. */
export function UnitOptions({ units, language = "en" }: { units: readonly RecipeUnit[]; language?: Language }) {
  return GROUPS.map((group) => {
    const shown = group.units.filter((unit) => units.includes(unit));
    return shown.length > 0 && (
      <optgroup key={group.label} label={group.label}>
        {shown.map((unit) => <option key={unit} value={unit}>{unitLabel(unit, group.amount, language)}</option>)}
      </optgroup>
    );
  });
}
