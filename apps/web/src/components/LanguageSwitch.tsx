import { type Language, LANGUAGES } from "@plusyou/core";

export function LanguageSwitch({ value, onChange, available, label = "Language" }: {
  value: Language;
  onChange: (language: Language) => void;
  /** Offers only these. All of them by default. */
  available?: Language[];
  label?: string;
}) {
  return (
    <div className="segmented language-switch" role="group" aria-label={label}>
      {LANGUAGES.filter(({ id }) => !available || available.includes(id)).map(({ id, label }) => (
        <button key={id} type="button" lang={id} aria-pressed={value === id} onClick={() => onChange(id)}>{label}</button>
      ))}
    </div>
  );
}
