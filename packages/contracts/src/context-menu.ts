import { z } from "zod";

// Die Liste spiegelt die öffentlichen Host-Surfaces aus
// @wrapt/extension-contracts. Sie lebt hier zusätzlich, damit die zentrale
// Wrapt-Konfiguration ohne Abhängigkeit auf Frontend-Runtime-Typen validiert wird.
export const contextMenuConfigSurfaces = [
  "host.context-menu.project",
  "host.context-menu.file",
  "host.context-menu.directory",
  "host.context-menu.terminal",
  "host.context-menu.git",
  "host.context-menu.agent-session",
  "host.context-menu.tool",
  "host.context-menu.statusbar",
  "host.context-menu.extensions",
] as const;

export const contextMenuConfigSurfaceSchema = z.enum(contextMenuConfigSurfaces);
export const contextMenuSurfaceSettingsSchema = z.object({
  enabled: z.boolean().default(true),
});

// Alte lokale Configs können die inzwischen entfernte freie Fläche noch
// enthalten. Sie wird vor der Validierung verworfen, damit ein Update ohne
// manuelles Bearbeiten der Config startet.
const removedContextMenuSurfaces = new Set(["host.context-menu.empty"]);

const contextMenuConfigObjectSchema = z.object({
  enabled: z.boolean().default(true),
  surfaces: z.partialRecord(
    contextMenuConfigSurfaceSchema,
    contextMenuSurfaceSettingsSchema,
  ).default({}),
  statusBar: z.object({
    fontSizePx: z.number().min(10).max(20).default(12),
    alwaysShowLimits: z.boolean().default(false),
  }).prefault({}),
}).prefault({});

export const contextMenuConfigSchema = z.preprocess((value) => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return value;
  const surfaces = (value as { surfaces?: unknown }).surfaces;
  if (typeof surfaces !== "object" || surfaces === null || Array.isArray(surfaces)) return value;
  return {
    ...value,
    surfaces: Object.fromEntries(
      Object.entries(surfaces).filter(([surface]) => !removedContextMenuSurfaces.has(surface)),
    ),
  };
}, contextMenuConfigObjectSchema);

export const contextMenuConfigResponseSchema = z.object({
  contextMenu: contextMenuConfigSchema,
});

export const defaultContextMenuConfig = contextMenuConfigSchema.parse({});

export type ContextMenuConfigSurface = z.infer<typeof contextMenuConfigSurfaceSchema>;
export type ContextMenuConfig = z.infer<typeof contextMenuConfigSchema>;
export type ContextMenuConfigResponse = z.infer<typeof contextMenuConfigResponseSchema>;
