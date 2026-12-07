import type { FastifyRequest } from "fastify";

export function firstHeader(value: string | string[] | undefined): string | undefined {
  return (Array.isArray(value) ? value[0] : value)?.split(",")[0]?.trim();
}

export function isSameOriginRequest(request: FastifyRequest): boolean {
  const rawOrigin = firstHeader(request.headers.origin);
  const rawHost = firstHeader(request.headers["x-forwarded-host"]) ?? request.headers.host;
  const rawProtocol = firstHeader(request.headers["x-forwarded-proto"]) ?? request.protocol;
  if (!rawOrigin || !rawHost || (rawProtocol !== "http" && rawProtocol !== "https")) return false;
  try {
    return new URL(rawOrigin).origin === new URL(`${rawProtocol}://${rawHost}`).origin;
  } catch {
    return false;
  }
}

export function isSameOriginReadRequest(request: FastifyRequest): boolean {
  const fetchSite = firstHeader(request.headers["sec-fetch-site"]);
  if (fetchSite !== undefined && fetchSite !== "same-origin") return false;
  // Ein vorhandener Origin muss auch bei same-origin-Metadaten übereinstimmen.
  if (request.headers.origin !== undefined) return isSameOriginRequest(request);

  const rawHost = firstHeader(request.headers["x-forwarded-host"]) ?? request.headers.host;
  const rawProtocol = firstHeader(request.headers["x-forwarded-proto"]) ?? request.protocol;
  if (!rawHost || (rawProtocol !== "http" && rawProtocol !== "https")) return false;
  try {
    new URL(`${rawProtocol}://${rawHost}`);
    // Browser-GETs senden oft nur Fetch-Metadata, CLI-Aufrufe keinen der Header.
    return true;
  } catch {
    return false;
  }
}

export function isWebSocketOriginAllowed(request: FastifyRequest): boolean {
  return firstHeader(request.headers.origin) !== undefined && isSameOriginRequest(request);
}
