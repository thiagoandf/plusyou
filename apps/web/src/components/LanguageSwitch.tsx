import { type Language, LANGUAGES } from "@plusyou/core";

export function LanguageSwitch({ value, onChange, label, short = false }: {
  value: Language;
  onChange: (language: Language) => void;
  label: string;
  /** Shows "EN" instead of "English". */
  short?: boolean;
}) {
  return (
    <div className={`segmented language-switch ${short ? "short" : ""}`} role="group" aria-label={label}>
      {LANGUAGES.map(({ id, label: name }) => (
        <button key={id} type="button" lang={id} aria-label={name} aria-pressed={value === id} onClick={() => onChange(id)}>
          {short ? id.slice(0, 2).toUpperCase() : name}
        </button>
      ))}
    </div>
  );
}
