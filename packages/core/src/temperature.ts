import type { MeasureSystem } from "./amounts.ts";

export type TemperatureUnit = "C" | "F";

export function convertTemperature(value: number, from: TemperatureUnit, to: TemperatureUnit): number {
  if (from === to) return value;
  return from === "F" ? ((value - 32) * 5) / 9 : (value * 9) / 5 + 32;
}

/** Oven dials move in steps of 10°C / 25°F; meat and sugar temperatures need to be exact. */
function toDial(value: number, unit: TemperatureUnit): number {
  const [oven, step] = unit === "C" ? [120, 10] : [250, 25];
  return value >= oven ? Math.round(value / step) * step : Math.round(value);
}

const TEMPERATURE =
  /\b(\d{2,3})(?:\s*[-–]\s*(\d{2,3}))?(?:\s*(?:°|º|degrees?\s)\s*([FfCc])(?:ahrenheit|elsius)?|\s?([FC]))\b/g;

/** Rewrites temperatures in running text. Text that already gives both units is left alone. */
export function convertTemperaturesInText(text: string, system: MeasureSystem): string {
  if (system === "original") return text;
  const target: TemperatureUnit = system === "metric" ? "C" : "F";
  const units = new Set([...text.matchAll(TEMPERATURE)].map((m) => (m[3] ?? m[4])!.toUpperCase()));
  if (units.size !== 1 || units.has(target)) return text;
  const show = (value: string) =>
    toDial(convertTemperature(Number(value), target === "C" ? "F" : "C", target), target);
  return text.replace(TEMPERATURE, (_, low: string, high?: string) =>
    high ? `${show(low)}–${show(high)}°${target}` : `${show(low)}°${target}`,
  );
}
