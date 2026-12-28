import { COUNT_UNITS, type Language, type RecipeUnit, unitLabel, UNITS } from "@plusyou/core";
import { useMessages } from "../i18n/index.ts";

const GROUPS: { label: "volume" | "weight" | "count"; units: readonly RecipeUnit[]; amount: number }[] = [
  { label: "volume", units: UNITS.filter((unit) => unit.kind === "volume").map((unit) => unit.id), amount: 2 },
  { label: "weight", units: UNITS.filter((unit) => unit.kind === "mass").map((unit) => unit.id), amount: 2 },
  { label: "count", units: COUNT_UNITS, amount: 1 },
];

/** The given units as grouped options, for use inside a <select>. */
export function UnitOptions({ units, language }: { units: readonly RecipeUnit[]; language: Language }) {
  const m = useMessages();
  return GROUPS.map((group) => {
    const shown = group.units.filter((unit) => units.includes(unit));
    return shown.length > 0 && (
      <optgroup key={group.label} label={m.units[group.label]}>
        {shown.map((unit) => <option key={unit} value={unit}>{unitLabel(unit, group.amount, language)}</option>)}
      </optgroup>
    );
  });
}
