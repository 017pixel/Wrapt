/** Kleine, gemeinsam genutzte Zahlenhelfer für Messquellen und Collector. */

export function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function nonNegativeInteger(value: unknown): number | null {
  const number = finiteNumber(value);
  return number === null ? null : Math.max(0, Math.trunc(number));
}

export function positiveInteger(value: unknown): number | null {
  const number = nonNegativeInteger(value);
  return number !== null && number > 0 ? number : null;
}

export function byteCount(value: unknown): number | null {
  return nonNegativeInteger(value);
}

export function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}
