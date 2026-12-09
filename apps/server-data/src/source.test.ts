import { describe, expect, it } from "vitest";
import { usedMemoryBytes } from "./source.js";

describe("Speicherquelle", () => {
  it("bevorzugt den aktiven Speicher statt total - free", () => {
    expect(usedMemoryBytes(1_000, 700, 300)).toBe(300);
  });

  it("fällt ohne aktiven Wert auf total - available zurück", () => {
    expect(usedMemoryBytes(1_000, 700, null)).toBe(300);
    expect(usedMemoryBytes(1_000, 1_200, null)).toBe(0);
  });

  it("liefert null, wenn keine belastbare Rechnung möglich ist", () => {
    expect(usedMemoryBytes(null, 700, null)).toBeNull();
    expect(usedMemoryBytes(1_000, null, null)).toBeNull();
  });
});
