import { describe, expect, it } from "vitest";
import { createTokenVerifier, parseBearerHeader } from "./auth.js";

const token = "t".repeat(32);

describe("Bearer-Authentifizierung", () => {
  it("akzeptiert ein gültiges Token", () => {
    expect(createTokenVerifier(token).verify(`Bearer ${token}`)).toBe(true);
  });

  it("akzeptiert das Schema unabhängig von der Großschreibung", () => {
    expect(createTokenVerifier(token).verify(`bearer ${token}`)).toBe(true);
    expect(createTokenVerifier(token).verify(`BEARER ${token}`)).toBe(true);
  });

  it("lehnt ein falsches Token ab", () => {
    expect(createTokenVerifier(token).verify(`Bearer ${"x".repeat(token.length)}`)).toBe(false);
  });

  it("lehnt ein Token mit anderer Länge ab", () => {
    expect(createTokenVerifier(token).verify(`Bearer ${token}x`)).toBe(false);
    expect(createTokenVerifier(token).verify(`Bearer ${token.slice(1)}`)).toBe(false);
  });

  it("lehnt fehlenden Header und fremde Schemata ab", () => {
    expect(createTokenVerifier(token).verify(undefined)).toBe(false);
    expect(createTokenVerifier(token).verify("")).toBe(false);
    expect(createTokenVerifier(token).verify(token)).toBe(false);
    expect(createTokenVerifier(token).verify(`Basic ${token}`)).toBe(false);
  });

  it("lehnt mehrere Leerzeichen ab", () => {
    expect(parseBearerHeader(`Bearer  ${token}`)).toBeNull();
    expect(createTokenVerifier(token).verify(`Bearer  ${token}`)).toBe(false);
  });

  it("akzeptiert nur genau ein Leerzeichen zwischen Schema und Token", () => {
    expect(parseBearerHeader(`Bearer ${token}`)).toBe(token);
    expect(parseBearerHeader(` Bearer ${token} `)).toBe(token);
    expect(parseBearerHeader(`Bearer\t${token}`)).toBeNull();
  });
});
