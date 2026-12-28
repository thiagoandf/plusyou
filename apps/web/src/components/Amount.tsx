import { displayAmount, equivalentAmounts, type Ingredient, type MeasureSystem } from "@plusyou/core";
import { useEffect, useRef, useState } from "react";

const withSign = (amount: { text: string; approximate: boolean }) =>
  amount.approximate ? `≈ ${amount.text}` : amount.text;

/** An ingredient's amount. Tapping it lists the same amount in other units. */
export function Amount({ ingredient, factor, system }: { ingredient: Ingredient; factor: number; system: MeasureSystem }) {
  const [unit, setUnit] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);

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

  const amount = displayAmount(ingredient, { factor, system, unit });
  if (!amount) return null;
  const options = equivalentAmounts(ingredient, factor);
  if (options.length < 2) return <strong className="amount">{withSign(amount)}</strong>;

  return (
    <span className="amount-picker" ref={root}>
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
        <span className="amount-options">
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
        </span>
      )}
    </span>
  );
}
