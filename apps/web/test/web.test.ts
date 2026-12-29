import { type Recipe, recipeInput } from "@plusyou/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../src/api/client.ts";
import { en } from "../src/i18n/en.ts";
import { errorText, explainIssue } from "../src/i18n/errors.ts";
import { ptBR } from "../src/i18n/pt-BR.ts";
import { loadProgress, NO_PROGRESS, saveProgress } from "../src/lib/cooking.ts";
import { describePath, removeLanguage, toFormState, toRecipeInput } from "../src/lib/recipe-form.ts";

const make = (input: object): Recipe => ({ ...recipeInput.parse(input), slug: "x", createdAt: "", updatedAt: "v1" });
const cake = make({
  language: "pt-BR", title: "Bolo", tags: ["meal:dessert"], servings: 8, servingsUnit: "fatias", cookMinutes: 40, notes: "Fica melhor frio",
  ingredients: [
    { quantity: 1 / 3, unit: "cup", name: "leite", note: "morno" }, { quantity: "2-3", name: "ovos" }, { name: "sal", section: "Cobertura" },
  ],
  steps: [{ text: "Misture" }, { text: "Cubra", section: "Cobertura" }],
  translations: {
    en: {
      title: "Cake", ingredients: [{ name: "milk", note: "warm" }, { name: "eggs" }, { name: "salt", section: "Topping" }],
      steps: [{ text: "Mix" }, { text: "Cover", section: "Topping" }],
    },
  },
});

describe("the recipe form", () => {
  it("changes nothing when a recipe is opened and saved", () => {
    const { slug, createdAt, updatedAt, ...content } = cake;
    const saved = recipeInput.parse(toRecipeInput(toFormState(cake, "en")));
    // A third is written as 1/3 in the form and read back.
    expect(saved).toEqual(content);
  });

  it("keeps text that exists in only one language when that language is removed", () => {
    const form = removeLanguage(toFormState(cake, "en"), "pt-BR", "en");
    const saved = recipeInput.parse(toRecipeInput(form));
    expect([saved.language, saved.title, saved.notes, saved.translations]).toEqual(["en", "Cake", "Fica melhor frio", {}]);
  });

  it("reports every mistake, in the reader's language", () => {
    const form = toFormState(undefined, "pt-BR");
    form.ingredients = [{ id: 1, kind: "item", quantity: "um monte", unit: "", name: {}, note: {} }];
    form.imageUrl = "foto.jpg";
    const { issues } = recipeInput.safeParse(toRecipeInput(form)).error!;
    const lines = issues.map((issue) => `${describePath(issue.path.join("."), ptBR)}: ${explainIssue(issue, ptBR)}`);
    expect(lines.sort()).toEqual([
      "Ingrediente 1, ingrediente: não pode ficar vazio",
      "Ingrediente 1, quantidade: não parece uma quantidade. Escreva como 2, 1 1/2 ou 0,75",
      "Link da foto: precisa ser um link começando com http:// ou https://",
      "Título: não pode ficar vazio",
    ]);
    expect(describePath("translations.en.steps.1.text", en)).toBe("English: Step 2, text");
  });
});

describe("error texts", () => {
  it("explains known failures and hides the rest", () => {
    expect(errorText(new ApiError(0, ""), en)).toBe(en.errors.offline);
    expect(errorText(new ApiError(409, ""), en, { 409: "taken" })).toBe("taken");
    expect(errorText(new TypeError("x is undefined"), en)).toBe(en.errors.server);
  });
});

describe("cooking progress", () => {
  const HOUR = 60 * 60 * 1000;
  const progress = { ticked: [0, 2], yieldText: "4" };

  beforeEach(() => {
    const items = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
    });
  });

  it("lasts for the day, for that version of that recipe", () => {
    saveProgress(cake, progress, 0);
    expect(loadProgress(cake, 11 * HOUR)).toEqual(progress);
    expect(loadProgress(cake, 13 * HOUR)).toEqual(NO_PROGRESS);
    expect(loadProgress({ ...cake, updatedAt: "v2" }, HOUR)).toEqual(NO_PROGRESS);
    expect(loadProgress({ ...cake, slug: "y" }, HOUR)).toEqual(NO_PROGRESS);
  });

  it("clears up after itself", () => {
    saveProgress(cake, progress, 0);
    saveProgress({ ...cake, slug: "y" }, progress, 13 * HOUR);
    expect(Object.keys(JSON.parse(localStorage.getItem("cooking")!))).toEqual(["y"]);
    saveProgress({ ...cake, slug: "y" }, NO_PROGRESS, 13 * HOUR);
    expect(localStorage.getItem("cooking")).toBe("{}");
  });

  it("copes with storage that is blocked or damaged", () => {
    localStorage.setItem("cooking", "{nope");
    expect(loadProgress(cake)).toEqual(NO_PROGRESS);
    vi.stubGlobal("localStorage", undefined);
    saveProgress(cake, progress);
    expect(loadProgress(cake)).toEqual(NO_PROGRESS);
  });
});
