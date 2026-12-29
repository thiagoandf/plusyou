import { describe, expect, it } from "vitest";
import {
  convertTemperaturesInText,
  convertibleUnits,
  countTags,
  displayAmount,
  equivalentAmounts,
  filterRecipes,
  findDensity,
  findUnit,
  formatFraction,
  localizeRecipe,
  matchLanguage,
  normalizeTag,
  parseIngredientLine,
  parseIngredientList,
  parseQuantity,
  parseStepList,
  recipeChanges,
  recipeInput,
  recipeJsonSchema,
  recipeLanguages,
  slugify,
} from "../src/index.ts";

const item = (quantity: number | null, unit: string | null, name: string, quantityMax: number | null = null) => ({
  quantity, quantityMax, unit, name,
});

describe("quantities", () => {
  it.each([
    ["2", 2, null], ["1 1/2", 1.5, null], ["1½", 1.5, null], ["½", 0.5, null], ["1-1/2", 1.5, null],
    ["0.25", 0.25, null], ["1,5", 1.5, null], ["1,000", 1000, null], ["2-3", 2, 3], ["2 to 3", 2, 3],
    ["1/2 – 1", 0.5, 1], ["1 1/2-2", 1.5, 2], ["1⁄4", 0.25, null],
    ["1 e 1/2", 1.5, null], ["1 e ½", 1.5, null], ["2 a 3", 2, 3],
  ])("parses %s", (text, quantity, quantityMax) => {
    expect(parseQuantity(text)).toEqual({ quantity, quantityMax });
  });
  it.each(["", "some", "1/0", "2 cups", "-1"])("rejects %j", (text) => {
    expect(parseQuantity(text)).toBeNull();
  });
  it("formats fractions", () => {
    expect([0.333, 1.5, 2.999, 3, 0.67].map((n) => formatFraction(n))).toEqual(["1/3", "1 1/2", "3", "3", "2/3"]);
    expect(formatFraction(2.45)).toBeNull();
    expect(formatFraction(0.001)).toBeNull();
  });
});

describe("units", () => {
  it("resolves aliases, and T versus t", () => {
    expect(["Tablespoons", "T", "t", "Cups", "oz.", "Fluid Ounces"].map((u) => findUnit(u)?.id)).toEqual([
      "tbsp", "tbsp", "tsp", "cup", "oz", "fl oz",
    ]);
    expect(findUnit("clove")).toBeNull();
  });
  it("finds densities by the last word", () => {
    expect(findDensity("unsalted butter")?.name).toBe("butter");
    expect(findDensity("dark brown sugar, packed")?.name).toBe("brown sugar");
    expect(findDensity("all-purpose flour")?.name).toBe("flour");
    expect(findDensity("butter beans")).toBeNull();
    expect(findDensity("sugar snap peas")).toBeNull();
  });
});

describe("displayAmount", () => {
  it("keeps the original and scales it", () => {
    expect(displayAmount(item(1.5, "cup", "milk"))?.text).toBe("1 1/2 cups");
    expect(displayAmount(item(1.5, "cup", "milk"), { factor: 0.5 })?.text).toBe("3/4 cup");
    expect(displayAmount(item(2, "clove", "garlic", 3), { factor: 2 })?.text).toBe("4–6 cloves");
    expect(displayAmount(item(null, null, "salt"))).toBeNull();
  });
  it("converts to metric, weighing dry goods", () => {
    expect(displayAmount(item(1, "cup", "milk"), { system: "metric" })?.text).toBe("240 ml");
    expect(displayAmount(item(2, "cup", "flour"), { system: "metric" })).toEqual({
      text: "250 g", unit: "g", approximate: true,
    });
    expect(displayAmount(item(1, "tsp", "salt"), { system: "metric" })?.text).toBe("1 tsp");
    expect(displayAmount(item(3, "lb", "beef"), { system: "metric" })?.text).toBe("1.36 kg");
  });
  it("converts to US measures", () => {
    expect(displayAmount(item(250, "g", "flour"), { system: "us" })?.text).toBe("2 cups");
    expect(displayAmount(item(500, "g", "beef"), { system: "us" })?.text).toBe("1 1/8 lb");
    expect(displayAmount(item(100, "ml", "milk"), { system: "us" })?.text).toBe("6 3/4 tbsp");
    expect(displayAmount(item(15, "ml", "oil"), { system: "us" })?.text).toBe("1 tbsp");
  });
  it("lists equivalents, crossing to weight only for known ingredients", () => {
    expect(equivalentAmounts(item(1, "cup", "sugar")).map((a) => a.text)).toEqual(
      expect.arrayContaining(["1 cup", "16 tbsp", "240 ml", "200 g"]),
    );
    expect(equivalentAmounts(item(1, "cup", "sugar")).map((a) => a.unit)).not.toContain("tsp");
    expect(equivalentAmounts(item(1, "cup", "kale")).some((a) => a.unit === "g")).toBe(false);
    expect(equivalentAmounts(item(2, "clove", "garlic"))).toEqual([]);
  });
});

describe("choosing any unit", () => {
  it("offers all units, but crosses to weight only for known ingredients", () => {
    expect(convertibleUnits(item(1, "cup", "sugar"))).toEqual(expect.arrayContaining(["gallon", "dl", "g", "lb"]));
    expect(convertibleUnits(item(1, "cup", "kale"))).toContain("gallon");
    expect(convertibleUnits(item(1, "cup", "kale"))).not.toContain("g");
    expect(convertibleUnits(item(2, "clove", "garlic"))).toEqual([]);
    expect(convertibleUnits(item(null, "cup", "milk"))).toEqual([]);
  });
  it("never shows a tiny amount as zero", () => {
    expect(displayAmount(item(0.125, "tsp", "salt"), { unit: "gallon" })?.text).toBe("0.00016 gallon");
    expect(displayAmount(item(2, "cup", "milk"), { unit: "dl" })?.text).toBe("4.73 dl");
  });
});

describe("temperatures", () => {
  it("converts inside text", () => {
    expect(convertTemperaturesInText("Bake at 350°F for 20 min", "metric")).toBe("Bake at 180°C for 20 min");
    expect(convertTemperaturesInText("Bake at 180 C.", "us")).toBe("Bake at 350°F.");
    expect(convertTemperaturesInText("Cook to 165 degrees F", "metric")).toBe("Cook to 74°C");
    expect(convertTemperaturesInText("350°F (180°C)", "metric")).toBe("350°F (180°C)");
    expect(convertTemperaturesInText("Bake at 350°F", "original")).toBe("Bake at 350°F");
    expect(convertTemperaturesInText("Add 100 Cloves", "us")).toBe("Add 100 Cloves");
  });
});

describe("pasted text", () => {
  it.each([
    ["2 cups flour, sifted", { quantity: 2, unit: "cup", name: "flour", note: "sifted" }],
    ["200g sugar", { quantity: 200, unit: "g", name: "sugar" }],
    ["- 1½ tbsp of olive oil", { quantity: 1.5, unit: "tbsp", name: "olive oil" }],
    ["2-3 cloves garlic", { quantity: 2, quantityMax: 3, unit: "clove", name: "garlic" }],
    ["3 large eggs", { quantity: 3, unit: null, name: "large eggs" }],
    ["a pinch of salt", { quantity: 1, unit: "pinch", name: "salt" }],
    ["Salt to taste", { quantity: null, unit: null, name: "Salt to taste" }],
    ["2-inch piece ginger", { quantity: null, unit: null, name: "2-inch piece ginger" }],
  ])("reads %s", (line, expected) => {
    expect(parseIngredientLine(line)).toMatchObject(expected);
  });
  it("picks up sections and step numbers", () => {
    expect(parseIngredientList("1 egg\n\nSauce:\n1 cup cream").map((i) => i.section)).toEqual([null, "Sauce"]);
    expect(parseStepList("1. Mix\n2) Bake").map((s) => s.text)).toEqual(["Mix", "Bake"]);
  });
});

describe("Portuguese", () => {
  it.each([
    ["2 xícaras de farinha de trigo, peneirada", { quantity: 2, unit: "cup", name: "farinha de trigo", note: "peneirada" }],
    ["1 e 1/2 xícara (chá) de açúcar", { quantity: 1.5, unit: "cup", name: "açúcar" }],
    ["3 colheres de sopa de azeite", { quantity: 3, unit: "tbsp", name: "azeite" }],
    ["1 colher (chá) de sal", { quantity: 1, unit: "tsp", name: "sal" }],
    ["2 a 3 dentes de alho", { quantity: 2, quantityMax: 3, unit: "clove", name: "alho" }],
    ["uma pitada de sal", { quantity: 1, unit: "pinch", name: "sal" }],
    ["1 lata de leite condensado", { quantity: 1, unit: "can", name: "leite condensado" }],
    ["3 ovos", { quantity: 3, unit: null, name: "ovos" }],
    ["Sal a gosto", { quantity: null, unit: null, name: "Sal a gosto" }],
  ])("reads %s", (line, expected) => {
    expect(parseIngredientLine(line)).toMatchObject(expected);
  });
  it("knows weights by the start of the name", () => {
    const names = ["farinha de trigo", "açúcar mascavo", "manteiga sem sal", "leite condensado", "leite integral"];
    expect(names.map((name) => findDensity(name)?.name)).toEqual(["flour", "brown sugar", "butter", "condensed milk", "milk"]);
    for (const name of ["leite de coco", "leite em pó", "farinha de mandioca", "salsinha"]) expect(findDensity(name)).toBeNull();
  });
  it("prints units and decimals", () => {
    const show = (quantity: number, unit: string, name: string, system?: "metric") =>
      displayAmount(item(quantity, unit, name), { language: "pt-BR", system })?.text;
    expect(show(2, "cup", "leite")).toBe("2 xícaras");
    expect(show(1.5, "tbsp", "sal")).toBe("1 1/2 col. sopa");
    expect(show(3, "clove", "alho")).toBe("3 dentes");
    expect(show(3, "lb", "carne", "metric")).toBe("1,36 kg");
  });
  it("matches browser languages", () => {
    expect(["pt-PT", "pt", "en-GB", "de", undefined].map(matchLanguage)).toEqual(["pt-BR", "pt-BR", "en", "en", "en"]);
  });
});

describe("translations", () => {
  const input = {
    language: "pt-BR" as const, title: "Bolo", description: "Fofinho", servingsUnit: "fatias",
    ingredients: [{ quantity: 2, unit: "xícaras", name: "farinha especial da vovó", section: "Massa" }, { quantity: 3, name: "ovos" }],
    steps: [{ text: "Misture" }],
    translations: { en: { title: "Cake", ingredients: [{ name: "flour", section: "Batter" }, {}], steps: [{ text: "Mix" }] } },
  };
  const stored = { ...recipeInput.parse(input), slug: "bolo", createdAt: "", updatedAt: "" };

  it("shows the translation, with the original where text is missing", () => {
    expect(recipeLanguages(stored)).toEqual(["en", "pt-BR"]);
    expect(localizeRecipe(stored, "en")).toMatchObject({
      language: "en", title: "Cake", description: "Fofinho",
      ingredients: [{ quantity: 2, unit: "cup", name: "flour", section: "Batter" }, { name: "ovos" }],
      steps: [{ text: "Mix" }],
    });
    expect(localizeRecipe(stored, "pt-BR")).toMatchObject({ title: "Bolo", steps: [{ text: "Misture" }] });
  });
  it("converts by weight in either language", () => {
    for (const language of ["en", "pt-BR"] as const) {
      const [flour] = localizeRecipe(stored, language).ingredients;
      expect(displayAmount(flour!, { system: "metric", language })?.text).toBe("250 g");
    }
  });
  it("rejects translations that don't line up", () => {
    const issues = (translations: object) =>
      recipeInput.safeParse({ ...input, translations }).error?.issues.map((issue) => issue.path.join("."));
    expect(issues({ en: { title: "Cake", steps: [{ text: "Mix" }] } })).toEqual(["translations.en.ingredients"]);
    expect(issues({ "pt-BR": { ...input.translations.en } })).toEqual(["translations.pt-BR"]);
    expect(issues({ fr: { title: "x" } })).toHaveLength(1);
  });
});

describe("recipe schema", () => {
  it("normalizes input", () => {
    const recipe = recipeInput.parse({
      title: " Soup ",
      tags: ["Cuisine: Thai", "Quick", "quick"],
      ingredients: [{ quantity: "2-3", unit: "Cups", name: "stock" }],
    });
    expect(recipe).toMatchObject({ title: "Soup", tags: ["cuisine:thai", "quick"], description: null, steps: [] });
    expect(recipe.ingredients[0]).toMatchObject({ quantity: 2, quantityMax: 3, unit: "cup" });
  });
  it("rejects bad input", () => {
    const bad = (value: object) => recipeInput.safeParse({ title: "x", ...value }).success;
    expect(bad({ imageUrl: "javascript:alert(1)" })).toBe(false);
    expect(bad({ ingrediants: [] })).toBe(false);
    expect(bad({ ingredients: [{ name: "x", quantity: "lots" }] })).toBe(false);
    expect(bad({ ingredients: [{ name: "x", quantity: 3, quantityMax: 2 }] })).toBe(false);
  });
  it("accepts only known units, in any spelling", () => {
    const unitOf = (unit: unknown) =>
      recipeInput.safeParse({ title: "x", ingredients: [{ name: "x", unit }] }).data?.ingredients[0]?.unit;
    expect(["T", "Cloves", " fl. oz ", "boxes", "", null, undefined].map(unitOf)).toEqual([
      "tbsp", "clove", "fl oz", "box", null, null, null,
    ]);
    const { error } = recipeInput.safeParse({ title: "x", ingredients: [{ name: "x", unit: "glug" }] });
    expect(error?.issues[0]).toMatchObject({ path: ["ingredients", 0, "unit"] });
    expect(error?.issues[0]?.message).toContain('"glug" is not a known unit');
  });
  it("exports a JSON Schema that lists the units", () => {
    const schema = recipeJsonSchema();
    expect(schema).toMatchObject({ type: "object", required: ["title"] });
    expect(JSON.stringify(schema)).toContain('"enum":["tsp","dessertspoon"');
  });
  it("normalizes slugs and tags", () => {
    expect(slugify("Grandma's Crème Brûlée!")).toBe("grandmas-creme-brulee");
    expect(slugify("おにぎり")).toBe("recipe");
    expect(normalizeTag(":x")).toBe("x");
  });
});

describe("searching recipes in memory", () => {
  const make = (slug: string, tags: string[], input: object) => ({
    ...recipeInput.parse({ title: slug, tags, ...input }),
    slug, createdAt: "", updatedAt: "",
  });
  const recipes = [
    make("a", ["meal:dessert", "vegetarian"], {
      language: "pt-BR", title: "Pudim de pão", ingredients: [{ name: "leite" }],
      translations: { en: { title: "Bread pudding", ingredients: [{ name: "milk" }] } },
    }),
    make("b", ["vegetarian"], { title: "Rice", source: "Vó Amália" }),
  ];
  const find = (query: string, tags: string[] = []) => filterRecipes(recipes, { query, tags }).map((r) => r.slug);

  it("needs every word and tag, ignoring accents, in any language", () => {
    expect([find(""), find("PAO leite"), find("milk pudding"), find("amalia"), find("milk rice")]).toEqual([["a", "b"], ["a"], ["a"], ["b"], []]);
    expect([find("", ["vegetarian"]), find("", ["vegetarian", "meal:dessert"]), find("rice", ["meal:dessert"])]).toEqual([["a", "b"], ["a"], []]);
  });

  it("counts tags", () => {
    expect(countTags(recipes)).toEqual([{ tag: "meal:dessert", count: 1 }, { tag: "vegetarian", count: 2 }]);
  });
});

describe("comparing versions of a recipe", () => {
  const make = (input: object) => ({ ...recipeInput.parse(input), slug: "x", createdAt: "", updatedAt: "" });
  const base = {
    language: "pt-BR", title: "Bolo", cookMinutes: 40,
    ingredients: [{ quantity: 2, unit: "cup", name: "leite", note: "morno" }, { quantity: 3, name: "ovos", section: "Massa" }],
    steps: [{ text: "Misture" }, { text: "Asse" }],
    translations: { en: { title: "Cake", ingredients: [{ name: "milk" }, { name: "eggs" }], steps: [{ text: "Mix" }, { text: "Bake" }] } },
  };

  it("finds nothing between equal versions", () => {
    expect(recipeChanges(make(base), make(base))).toEqual([]);
  });

  it("lists lines taken out and put in, per language", () => {
    const next = structuredClone(base);
    next.cookMinutes = 45;
    next.ingredients[0]!.quantity = 2.5;
    next.translations.en.title = "Big cake";
    expect(recipeChanges(make(base), make(next))).toEqual([
      { field: "cookMinutes", removed: ["40"], added: ["45"] },
      { field: "title", language: "en", removed: ["Cake"], added: ["Big cake"] },
      { field: "ingredients", language: "pt-BR", removed: ["2 xícaras leite, morno"], added: ["2 1/2 xícaras leite, morno"] },
    ]);
  });

  it("notices a new order and a removed language", () => {
    expect(recipeChanges(make(base), make({ ...base, steps: [...base.steps].reverse(), translations: {} }))).toEqual([
      { field: "title", language: "en", removed: ["Cake"], added: [] },
      { field: "ingredients", language: "en", removed: ["milk", "eggs"], added: [] },
      { field: "steps", language: "en", removed: ["Mix", "Bake"], added: [] },
      { field: "steps", language: "pt-BR", removed: [], added: [] },
    ]);
  });
});
