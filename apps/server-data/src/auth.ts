import { createHash, timingSafeEqual } from "node:crypto";

// Bearer-Schema: genau ein Leerzeichen zwischen Schema und Token. Das Schema
// ist case-insensitiv; Token aus Query oder Cookie werden bewusst nicht geprüft.
const BEARER_PATTERN = /^Bearer( )(\S+)$/i;

export function parseBearerHeader(header: string | undefined): string | null {
  if (typeof header !== "string") return null;
  const match = BEARER_PATTERN.exec(header.trim());
  return match?.[2] ?? null;
}

export interface TokenVerifier {
  verify(header: string | undefined): boolean;
}

/**
 * Vergleicht über SHA-256 und timingSafeEqual, damit weder die Tokenlänge noch
 * einzelne Zeichen aus der Laufzeit ablesbar sind.
 */
export function createTokenVerifier(token: string): TokenVerifier {
  const expected = createHash("sha256").update(token, "utf8").digest();
  return {
    verify(header: string | undefined): boolean {
      const candidate = parseBearerHeader(header);
      if (candidate === null) return false;
      const actual = createHash("sha256").update(candidate, "utf8").digest();
      return timingSafeEqual(expected, actual);
    },
  };
}
