const VULGAR: Record<string, string> = {
  "¼": "1/4", "½": "1/2", "¾": "3/4", "⅓": "1/3", "⅔": "2/3",
  "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8",
  "⅕": "1/5", "⅖": "2/5", "⅗": "3/5", "⅘": "4/5", "⅙": "1/6", "⅚": "5/6",
};
const V = `[${Object.keys(VULGAR).join("")}]`;
const NUMBER = [
  `\\d+\\s*(?:e\\s+)?${V}`, // 1½, 1 e ½
  V, // ½
  `\\d+\\s+(?:e\\s+)?\\d+\\s*[/⁄]\\s*\\d+`, // 1 1/2, 1 e 1/2
  `\\d+-\\d+[/⁄]\\d+`, // 1-1/2
  `\\d+\\s*[/⁄]\\s*\\d+`, // 1/2
  `\\d{1,3}(?:,\\d{3})+(?!\\d)`, // 1,000
  `\\d+(?:[.,]\\d+)?`, // 1.5 or 1,5
].join("|");
const QUANTITY = new RegExp(`^(${NUMBER})(?:\\s*[-–—]\\s*(${NUMBER})|\\s+(?:to|a)\\s+(${NUMBER}))?`);

export interface Quantity {
  quantity: number;
  /** Upper end when the amount is a range ("2-3 cloves"). */
  quantityMax: number | null;
}

function parseNumber(raw: string): number | null {
  let text = raw.trim();
  if (/^\d{1,3}(,\d{3})+$/.test(text)) text = text.replace(/,/g, "");
  text = text
    .replace(/\s*e\s+/, " ")
    .replace(new RegExp(V, "g"), (c) => ` ${VULGAR[c]}`)
    .replace("⁄", "/")
    .replace(",", ".")
    .replace(/\s*\/\s*/, "/")
    .trim();
  const mixed = /^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/.exec(text);
  if (mixed) {
    const denominator = Number(mixed[3]);
    return denominator ? Number(mixed[1] ?? 0) + Number(mixed[2]) / denominator : null;
  }
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Reads an amount from the start of the text and returns what follows it. */
export function readQuantity(text: string): (Quantity & { rest: string }) | null {
  const input = text.trimStart();
  const match = QUANTITY.exec(input);
  if (!match) return null;
  const quantity = parseNumber(match[1]!);
  const maxText = match[2] ?? match[3];
  const max = maxText ? parseNumber(maxText) : null;
  if (quantity === null || (maxText && max === null)) return null;
  return {
    quantity: max !== null && max < quantity ? max : quantity,
    quantityMax: max === null || max === quantity ? null : Math.max(max, quantity),
    rest: input.slice(match[0].length),
  };
}

/** Parses "2", "1 1/2", "1½", "0.5", "2-3", "2 to 3", "2 a 3". Null if it isn't just an amount. */
export function parseQuantity(text: string): Quantity | null {
  const result = readQuantity(text);
  if (!result || result.rest.trim()) return null;
  return { quantity: result.quantity, quantityMax: result.quantityMax };
}

const FRACTIONS: [number, string][] = [
  [0, ""], [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [3 / 8, "3/8"], [1 / 2, "1/2"],
  [5 / 8, "5/8"], [2 / 3, "2/3"], [3 / 4, "3/4"], [7 / 8, "7/8"], [1, ""],
];

/** Formats as a kitchen fraction such as "1 1/2", or null if none is within the relative tolerance. */
export function formatFraction(value: number, tolerance = 0.0101): string | null {
  if (value <= 0) return value === 0 ? "0" : null;
  const whole = Math.floor(value);
  let best = FRACTIONS[0]!;
  for (const candidate of FRACTIONS) {
    if (Math.abs(value - whole - candidate[0]) < Math.abs(value - whole - best[0])) best = candidate;
  }
  const snapped = whole + best[0];
  if (snapped === 0 || Math.abs(snapped - value) / value > tolerance) return null;
  const integer = best[0] === 1 ? whole + 1 : whole;
  return [integer || "", best[0] === 1 ? "" : best[1]].filter(Boolean).join(" ");
}

export function formatDecimal(value: number): string {
  // Tiny amounts keep two significant digits, so they never print as "0".
  return String(Number(value < 0.1 ? value.toPrecision(2) : value.toFixed(2)));
}
