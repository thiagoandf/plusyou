import { fold } from "./text.ts";

export interface Density {
  name: string;
  /** Grams per millilitre. */
  gPerMl: number;
  /** Liquids are measured by volume in every system; the rest is weighed in metric. */
  liquid?: boolean;
  aliases?: string[];
}

const perCup = (grams: number) => grams / 236.58824;

/** Typical kitchen weights. To teach the converter an ingredient, add a row. */
export const DENSITIES: readonly Density[] = [
  { name: "water", gPerMl: 1, liquid: true },
  { name: "stock", gPerMl: 1, liquid: true, aliases: ["broth"] },
  { name: "wine", gPerMl: 0.99, liquid: true },
  { name: "vinegar", gPerMl: 1.01, liquid: true },
  { name: "lemon juice", gPerMl: 1.03, liquid: true, aliases: ["lime juice", "orange juice", "juice"] },
  { name: "soy sauce", gPerMl: 1.15, liquid: true },
  { name: "milk", gPerMl: 1.03, liquid: true, aliases: ["buttermilk"] },
  { name: "cream", gPerMl: 1, liquid: true, aliases: ["whipping cream"] },
  { name: "oil", gPerMl: 0.92, liquid: true },
  { name: "vanilla extract", gPerMl: 0.88, liquid: true },
  { name: "flour", gPerMl: perCup(125), aliases: ["plain flour"] },
  { name: "bread flour", gPerMl: perCup(130) },
  { name: "whole wheat flour", gPerMl: perCup(120), aliases: ["wholemeal flour"] },
  { name: "almond flour", gPerMl: perCup(96), aliases: ["ground almonds", "almond meal"] },
  { name: "rice flour", gPerMl: perCup(158) },
  { name: "cornstarch", gPerMl: perCup(120), aliases: ["corn starch", "cornflour"] },
  { name: "cornmeal", gPerMl: perCup(156), aliases: ["polenta"] },
  { name: "sugar", gPerMl: perCup(200), aliases: ["caster sugar", "granulated sugar"] },
  { name: "brown sugar", gPerMl: perCup(213) },
  { name: "powdered sugar", gPerMl: perCup(120), aliases: ["icing sugar", "confectioners sugar"] },
  { name: "honey", gPerMl: perCup(340), aliases: ["molasses"] },
  { name: "maple syrup", gPerMl: perCup(315), aliases: ["syrup"] },
  { name: "butter", gPerMl: perCup(227), aliases: ["margarine"] },
  { name: "peanut butter", gPerMl: perCup(258), aliases: ["almond butter", "tahini"] },
  { name: "yogurt", gPerMl: perCup(245), aliases: ["yoghurt", "sour cream", "creme fraiche"] },
  { name: "cream cheese", gPerMl: perCup(232), aliases: ["mascarpone"] },
  { name: "condensed milk", gPerMl: perCup(306) },
  { name: "mayonnaise", gPerMl: perCup(220), aliases: ["mayo"] },
  { name: "grated parmesan", gPerMl: perCup(100), aliases: ["parmesan"] },
  { name: "grated cheese", gPerMl: perCup(113), aliases: ["shredded cheese", "cheddar", "mozzarella"] },
  { name: "rice", gPerMl: perCup(190) },
  { name: "oats", gPerMl: perCup(90) },
  { name: "breadcrumbs", gPerMl: perCup(108), aliases: ["bread crumbs"] },
  { name: "panko", gPerMl: perCup(55) },
  { name: "lentils", gPerMl: perCup(192) },
  { name: "cocoa powder", gPerMl: perCup(85), aliases: ["cocoa"] },
  { name: "chocolate chips", gPerMl: perCup(170) },
  { name: "raisins", gPerMl: perCup(150) },
  { name: "walnuts", gPerMl: perCup(115), aliases: ["pecans"] },
  { name: "almonds", gPerMl: perCup(142) },
  { name: "shredded coconut", gPerMl: perCup(85), aliases: ["desiccated coconut"] },
  { name: "salt", gPerMl: perCup(288) },
  { name: "baking soda", gPerMl: perCup(230), aliases: ["bicarbonate of soda"] },
  { name: "baking powder", gPerMl: perCup(200) },
];

const entries = DENSITIES.flatMap((density) =>
  [density.name, ...(density.aliases ?? [])].map((key) => ({ key: fold(key), density })),
).sort((a, b) => b.key.length - a.key.length);

/**
 * Matches on the END of the name, because that is where English puts the actual
 * ingredient: "unsalted butter" is butter, "butter beans" are not.
 */
export function findDensity(ingredientName: string): Density | null {
  const name = fold(ingredientName.replace(/[,(].*$/, "")).replace(/['’]/g, "").replace(/-/g, " ");
  return entries.find(({ key }) => name === key || name.endsWith(` ${key}`))?.density ?? null;
}
