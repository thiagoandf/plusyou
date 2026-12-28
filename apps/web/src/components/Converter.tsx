import {
  convertTemperature,
  DENSITIES,
  equivalentAmounts,
  findDensity,
  type Language,
  parseQuantity,
  type TemperatureUnit,
  UNITS,
} from "@plusyou/core";
import { XIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useLanguage, useMessages } from "../i18n/index.ts";
import { UnitOptions } from "./UnitOptions.tsx";

const MEASURES = UNITS.map((unit) => unit.id);

function convertAll(amount: string, unit: string, ingredient: string, language: Language): string[] | null {
  if (unit === "°F" || unit === "°C") {
    const value = Number(amount.trim().replace(",", ".") || NaN);
    if (!Number.isFinite(value)) return null;
    const from = unit[1] as TemperatureUnit;
    const to = from === "F" ? "C" : "F";
    return [`${Math.round(convertTemperature(value, from, to))} °${to}`];
  }
  const parsed = parseQuantity(amount);
  if (!parsed) return null;
  return equivalentAmounts({ ...parsed, unit, name: ingredient }, 1, language)
    .filter((result) => result.unit !== unit)
    .map((result) => (result.approximate ? `≈ ${result.text}` : result.text));
}

/** Stays open beside the recipe, so you can keep reading while you convert. */
export function Converter({ onClose }: { onClose: () => void }) {
  const m = useMessages();
  const language = useLanguage();
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState("cup");
  const [ingredient, setIngredient] = useState("");
  const isTemperature = unit.startsWith("°");
  const ingredients = DENSITIES.flatMap((density) => (language === "pt-BR" ? (density.pt?.[0] ?? []) : density.name));
  const results = convertAll(amount, unit, ingredient, language);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside className="converter panel" aria-label={m.converter.label}>
      <header className="panel-header">
        <h2>{m.layout.converter}</h2>
        <button type="button" className="icon-button" aria-label={m.converter.close} onClick={onClose}><XIcon /></button>
      </header>
      <div className="panel-body">
      <div className="converter-inputs">
        <label className="field">
          <span>{m.converter.amount}</span>
          <input autoFocus value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="field">
          <span>{m.converter.unit}</span>
          <select value={unit} onChange={(e) => setUnit(e.target.value)}>
            <UnitOptions units={MEASURES} language={language} />
            <optgroup label={m.units.temperature}>
              <option>°C</option>
              <option>°F</option>
            </optgroup>
          </select>
        </label>
      </div>
      {!isTemperature && (
        <label className="field">
          <span>{m.converter.ingredient}</span>
          <input list="known-ingredients" placeholder={m.converter.ingredientPlaceholder} value={ingredient} onChange={(e) => setIngredient(e.target.value)} />
          <datalist id="known-ingredients">
            {ingredients.map((name) => <option key={name} value={name} />)}
          </datalist>
        </label>
      )}
      <output aria-live="polite">
        {results === null ? (
          <p className="muted">{m.converter.enterAmount}</p>
        ) : (
          <ul className="equivalents">{results.map((text) => <li key={text}>{text}</li>)}</ul>
        )}
        {!isTemperature && ingredient.trim() && !findDensity(ingredient) && (
          <p className="muted">{m.converter.noWeight(ingredient.trim())}</p>
        )}
      </output>
      </div>
    </aside>
  );
}
