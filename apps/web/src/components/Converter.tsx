import {
  convertTemperature,
  DENSITIES,
  equivalentAmounts,
  findDensity,
  parseQuantity,
  type TemperatureUnit,
  UNITS,
} from "@plusyou/core";
import { XIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";

const groups = [
  { label: "Volume", units: UNITS.filter((unit) => unit.kind === "volume") },
  { label: "Weight", units: UNITS.filter((unit) => unit.kind === "mass") },
];

function convertAll(amount: string, unit: string, ingredient: string): string[] | null {
  if (unit === "°F" || unit === "°C") {
    const value = Number(amount.trim().replace(",", ".") || NaN);
    if (!Number.isFinite(value)) return null;
    const from = unit[1] as TemperatureUnit;
    const to = from === "F" ? "C" : "F";
    return [`${Math.round(convertTemperature(value, from, to))} °${to}`];
  }
  const parsed = parseQuantity(amount);
  if (!parsed) return null;
  return equivalentAmounts({ ...parsed, unit, name: ingredient })
    .filter((result) => result.unit !== unit)
    .map((result) => (result.approximate ? `≈ ${result.text}` : result.text));
}

/** Stays open beside the recipe, so you can keep reading while you convert. */
export function Converter({ onClose }: { onClose: () => void }) {
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState("cup");
  const [ingredient, setIngredient] = useState("");
  const isTemperature = unit.startsWith("°");
  const results = convertAll(amount, unit, ingredient);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside className="converter panel" aria-label="Measure converter">
      <header className="panel-header">
        <h2>Converter</h2>
        <button type="button" className="icon-button" aria-label="Close converter" onClick={onClose}><XIcon /></button>
      </header>
      <div className="panel-body">
      <div className="converter-inputs">
        <label className="field">
          <span>Amount</span>
          <input autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>Unit</span>
          <select value={unit} onChange={(e) => setUnit(e.target.value)}>
            {groups.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.units.map((u) => <option key={u.id} value={u.id}>{u.many}</option>)}
              </optgroup>
            ))}
            <optgroup label="Temperature">
              <option>°C</option>
              <option>°F</option>
            </optgroup>
          </select>
        </label>
      </div>
      {!isTemperature && (
        <label className="field">
          <span>Ingredient, for cups to grams</span>
          <input list="known-ingredients" placeholder="flour" value={ingredient} onChange={(e) => setIngredient(e.target.value)} />
          <datalist id="known-ingredients">
            {DENSITIES.map((density) => <option key={density.name} value={density.name} />)}
          </datalist>
        </label>
      )}
      <output aria-live="polite">
        {results === null ? (
          <p className="muted">Enter an amount like 2, 1 1/2 or 0.75.</p>
        ) : (
          <ul className="equivalents">{results.map((text) => <li key={text}>{text}</li>)}</ul>
        )}
        {!isTemperature && ingredient.trim() && !findDensity(ingredient) && (
          <p className="muted">No typical weight is known for “{ingredient.trim()}”, so only like-for-like units are shown.</p>
        )}
      </output>
      </div>
    </aside>
  );
}
