import {
  convertibleUnits,
  densityOf,
  type DisplayAmount,
  displayAmount,
  equivalentAmounts,
  type Language,
  type LocalizedIngredient,
  type MeasureSystem,
} from "@plusyou/core";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { UnitOptions } from "./UnitOptions.tsx";

const withSign = (amount: DisplayAmount) =>
  amount.approximate ? `≈ ${amount.text}` : amount.text;

/** An ingredient's amount. Tapping it shows the same amount in other units. */
export function Amount({ ingredient, factor, system, language }: {
  ingredient: LocalizedIngredient;
  factor: number;
  system: MeasureSystem;
  language: Language;
}) {
  const [unit, setUnit] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const [above, setAbove] = useState(false);

  // Choosing a system for the whole recipe replaces a unit picked for one line.
  useEffect(() => setUnit(null), [system]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => !root.current?.contains(event.target as Node) && setOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Opens upwards when there isn't room below; the ingredients panel may be pinned.
  useLayoutEffect(() => {
    if (!open) return setAbove(false);
    const { height } = popup.current!.getBoundingClientRect();
    const anchor = button.current!.getBoundingClientRect();
    const below = window.innerHeight - anchor.bottom;
    setAbove(below < height + 16 && anchor.top > below);
  }, [open]);

  const amount = displayAmount(ingredient, { factor, system, unit, language });
  if (!amount) return null;
  const units = convertibleUnits(ingredient);
  const options = equivalentAmounts(ingredient, factor, language);
  // A unit picked from the full list joins the suggestions, so its amount is visible there too.
  if (!options.some((option) => option.unit === amount.unit)) options.push(amount);
  if (units.length === 0) return <strong className="amount">{withSign(amount)}</strong>;

  return (
    <div className="amount-picker" ref={root}>
      <button
        ref={button}
        type="button"
        className="amount"
        aria-expanded={open}
        aria-label={`${withSign(amount)}, show in other units`}
        onClick={() => setOpen(!open)}
      >
        {withSign(amount)}
      </button>
      {open && (
        <div ref={popup} className={`amount-popup ${above ? "above" : ""}`} role="group" aria-label={`${ingredient.name} in other units`}>
          {options.map((option) => (
            <button
              key={option.unit}
              type="button"
              aria-pressed={option.unit === amount.unit}
              onClick={() => {
                setUnit(option.unit);
                setOpen(false);
                button.current?.focus();
              }}
            >
              {withSign(option)}
            </button>
          ))}
          <label>
            <span>Other unit</span>
            <select value={amount.unit!} onChange={(event) => setUnit(event.target.value)}>
              <UnitOptions units={units} language={language} />
            </select>
          </label>
          {!densityOf(ingredient) && (
            <p className="muted">
              No typical weight is known for {ingredient.name}, so it can't switch between volume and weight.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
