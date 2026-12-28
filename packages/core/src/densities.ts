import { fold } from "./text.ts";

export interface Density {
  name: string;
  /** Grams per millilitre. */
  gPerMl: number;
  /** Liquids are measured by volume in every system; the rest is weighed in metric. */
  liquid?: boolean;
  aliases?: string[];
  /** Portuguese names. */
  pt?: string[];
}

const perCup = (grams: number) => grams / 236.58824;

/** Typical kitchen weights. To teach the converter an ingredient, add a row. */
export const DENSITIES: readonly Density[] = [
  { name: "water", gPerMl: 1, liquid: true, pt: ["água"] },
  { name: "stock", gPerMl: 1, liquid: true, aliases: ["broth"], pt: ["caldo de galinha", "caldo de frango", "caldo de legumes", "caldo de carne"] },
  { name: "wine", gPerMl: 0.99, liquid: true, pt: ["vinho"] },
  { name: "vinegar", gPerMl: 1.01, liquid: true, pt: ["vinagre", "vinagre de maçã", "vinagre de vinho", "vinagre de arroz"] },
  { name: "lemon juice", gPerMl: 1.03, liquid: true, aliases: ["lime juice", "orange juice", "juice"], pt: ["suco de limão", "suco de laranja"] },
  { name: "soy sauce", gPerMl: 1.15, liquid: true, pt: ["shoyu", "molho shoyu", "molho de soja"] },
  { name: "milk", gPerMl: 1.03, liquid: true, aliases: ["buttermilk"], pt: ["leite"] },
  { name: "cream", gPerMl: 1, liquid: true, aliases: ["whipping cream"], pt: ["creme de leite"] },
  { name: "oil", gPerMl: 0.92, liquid: true, pt: ["óleo", "óleo de soja", "óleo de girassol", "óleo de milho", "óleo de coco", "azeite", "azeite de oliva"] },
  { name: "vanilla extract", gPerMl: 0.88, liquid: true, pt: ["extrato de baunilha", "essência de baunilha"] },
  { name: "flour", gPerMl: perCup(125), aliases: ["plain flour"], pt: ["farinha", "farinha de trigo"] },
  { name: "bread flour", gPerMl: perCup(130) },
  { name: "whole wheat flour", gPerMl: perCup(120), aliases: ["wholemeal flour"], pt: ["farinha integral", "farinha de trigo integral"] },
  { name: "almond flour", gPerMl: perCup(96), aliases: ["ground almonds", "almond meal"], pt: ["farinha de amêndoa", "farinha de amêndoas"] },
  { name: "rice flour", gPerMl: perCup(158), pt: ["farinha de arroz"] },
  { name: "cornstarch", gPerMl: perCup(120), aliases: ["corn starch", "cornflour"], pt: ["amido de milho", "maisena", "maizena"] },
  { name: "cornmeal", gPerMl: perCup(156), aliases: ["polenta"], pt: ["fubá"] },
  { name: "sugar", gPerMl: perCup(200), aliases: ["caster sugar", "granulated sugar"], pt: ["açúcar"] },
  { name: "brown sugar", gPerMl: perCup(213), pt: ["açúcar mascavo"] },
  { name: "powdered sugar", gPerMl: perCup(120), aliases: ["icing sugar", "confectioners sugar"], pt: ["açúcar de confeiteiro", "açúcar impalpável"] },
  { name: "honey", gPerMl: perCup(340), aliases: ["molasses"], pt: ["mel"] },
  { name: "maple syrup", gPerMl: perCup(315), aliases: ["syrup"] },
  { name: "butter", gPerMl: perCup(227), aliases: ["margarine"], pt: ["manteiga", "margarina"] },
  { name: "peanut butter", gPerMl: perCup(258), aliases: ["almond butter", "tahini"], pt: ["manteiga de amendoim", "pasta de amendoim"] },
  { name: "yogurt", gPerMl: perCup(245), aliases: ["yoghurt", "sour cream", "creme fraiche"], pt: ["iogurte", "creme azedo"] },
  { name: "cream cheese", gPerMl: perCup(232), aliases: ["mascarpone"], pt: ["requeijão"] },
  { name: "condensed milk", gPerMl: perCup(306), pt: ["leite condensado"] },
  { name: "mayonnaise", gPerMl: perCup(220), aliases: ["mayo"], pt: ["maionese"] },
  { name: "grated parmesan", gPerMl: perCup(100), aliases: ["parmesan"], pt: ["parmesão", "queijo parmesão"] },
  { name: "grated cheese", gPerMl: perCup(113), aliases: ["shredded cheese", "cheddar", "mozzarella"], pt: ["queijo ralado", "muçarela", "mussarela"] },
  { name: "rice", gPerMl: perCup(190), pt: ["arroz"] },
  { name: "oats", gPerMl: perCup(90), pt: ["aveia", "aveia em flocos", "flocos de aveia"] },
  { name: "breadcrumbs", gPerMl: perCup(108), aliases: ["bread crumbs"], pt: ["farinha de rosca"] },
  { name: "panko", gPerMl: perCup(55) },
  { name: "lentils", gPerMl: perCup(192), pt: ["lentilha", "lentilhas"] },
  { name: "cocoa powder", gPerMl: perCup(85), aliases: ["cocoa"], pt: ["cacau em pó"] },
  { name: "chocolate chips", gPerMl: perCup(170), pt: ["gotas de chocolate"] },
  { name: "raisins", gPerMl: perCup(150), pt: ["uvas passas", "uva passa", "passas"] },
  { name: "walnuts", gPerMl: perCup(115), aliases: ["pecans"], pt: ["nozes"] },
  { name: "almonds", gPerMl: perCup(142), pt: ["amêndoas"] },
  { name: "shredded coconut", gPerMl: perCup(85), aliases: ["desiccated coconut"], pt: ["coco ralado"] },
  { name: "salt", gPerMl: perCup(288), pt: ["sal"] },
  { name: "baking soda", gPerMl: perCup(230), aliases: ["bicarbonate of soda"], pt: ["bicarbonato", "bicarbonato de sódio"] },
  { name: "baking powder", gPerMl: perCup(200), pt: ["fermento em pó", "fermento químico"] },
];

/** Longest first, so the most specific name wins. */
const index = (namesOf: (density: Density) => string[]) =>
  DENSITIES.flatMap((density) => namesOf(density).map((key) => ({ key: fold(key), density }))).sort(
    (a, b) => b.key.length - a.key.length,
  );
const english = index((density) => [density.name, ...(density.aliases ?? [])]);
const portuguese = index((density) => density.pt ?? []);

/**
 * English puts the actual ingredient at the END of the name: "unsalted butter" is
 * butter, "butter beans" are not. Portuguese puts it at the START, but "de" or
 * "em" after it makes it something else: "leite integral" is milk, "leite de
 * coco" and "leite em pó" are not.
 */
export function findDensity(ingredientName: string): Density | null {
  const name = fold(ingredientName.replace(/[,(].*$/, "")).replace(/['’]/g, "").replace(/-/g, " ");
  const match =
    english.find(({ key }) => name === key || name.endsWith(` ${key}`)) ??
    portuguese.find(
      ({ key }) => name === key || (name.startsWith(`${key} `) && !/^(de|do|da|em|com) /.test(name.slice(key.length + 1))),
    );
  return match?.density ?? null;
}
