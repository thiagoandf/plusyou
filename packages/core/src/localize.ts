import { LANGUAGE_IDS, type Language } from "./language.ts";
import type { Ingredient, Recipe, RecipeSummary } from "./recipe.ts";

export type LocalizedIngredient = Ingredient & {
  /** The name in every language the recipe has, so weights are found whichever one is shown. */
  names: string[];
};
export type LocalizedRecipe = Omit<Recipe, "ingredients"> & { ingredients: LocalizedIngredient[] };

/** The languages a recipe can be read in. */
export const recipeLanguages = (recipe: Pick<RecipeSummary, "language" | "translations">): Language[] =>
  LANGUAGE_IDS.filter((id) => id === recipe.language || recipe.translations[id]);

/** The summary in the given language, or unchanged when it isn't available in it. */
export function localizeSummary<T extends RecipeSummary>(recipe: T, language: Language): T {
  const translation = language === recipe.language ? undefined : recipe.translations[language];
  if (!translation) return recipe;
  return {
    ...recipe,
    language,
    title: translation.title,
    description: translation.description ?? recipe.description,
    servingsUnit: translation.servingsUnit ?? recipe.servingsUnit,
  };
}

/** Like localizeSummary, for a full recipe. Anything left untranslated keeps the original text. */
export function localizeRecipe(recipe: Recipe, language: Language): LocalizedRecipe {
  const translation = language === recipe.language ? undefined : recipe.translations[language];
  const translations = Object.values(recipe.translations);
  return {
    ...localizeSummary(recipe, language),
    ingredients: recipe.ingredients.map((ingredient, index) => {
      const text = translation?.ingredients[index];
      return {
        ...ingredient,
        name: text?.name ?? ingredient.name,
        note: text?.note ?? ingredient.note,
        section: text?.section ?? ingredient.section,
        names: [ingredient.name, ...translations.flatMap((t) => t.ingredients[index]?.name ?? [])],
      };
    }),
    steps: recipe.steps.map((step, index) => ({
      text: translation?.steps[index]?.text ?? step.text,
      section: translation?.steps[index]?.section ?? step.section,
    })),
    notes: translation?.notes ?? recipe.notes,
  };
}
