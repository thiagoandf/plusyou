/** To support another language, add a row here and its unit names in unit-names.ts. */
export const LANGUAGES = [
  { id: "en", label: "English", servings: "servings", decimalMark: "." },
  { id: "pt-BR", label: "Português", servings: "porções", decimalMark: "," },
] as const;

export type Language = (typeof LANGUAGES)[number]["id"];

export const LANGUAGE_IDS = LANGUAGES.map((language) => language.id);

export const languageInfo = (id: Language) => LANGUAGES.find((language) => language.id === id)!;

/** Picks a supported language from a tag such as "pt" or "en-GB"; English when there is none. */
export function matchLanguage(tag: string | null | undefined): Language {
  const base = tag?.toLowerCase().split("-")[0];
  return LANGUAGE_IDS.find((id) => id.toLowerCase().split("-")[0] === base) ?? "en";
}
