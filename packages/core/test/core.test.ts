import { describe, expect, it } from "vitest";
import {
  convertTemperaturesInText,
  displayAmount,
  equivalentAmounts,
  findDensity,
  findUnit,
  formatFraction,
  normalizeTag,
  parseIngredientLine,
  parseIngredientList,
  parseQuantity,
  parseStepList,
  recipeInput,
  recipeJsonSchema,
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
  it("exports a JSON Schema", () => {
    expect(recipeJsonSchema()).toMatchObject({ type: "object", required: ["title"] });
  });
  it("normalizes slugs and tags", () => {
    expect(slugify("Grandma's Crème Brûlée!")).toBe("grandmas-creme-brulee");
    expect(slugify("おにぎり")).toBe("recipe");
    expect(normalizeTag(":x")).toBe("x");
  });
});
