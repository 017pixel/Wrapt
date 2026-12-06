import { z } from "zod";
import { resetCreditSchema } from "./reset-credits.js";
import { isoDateSchema } from "./host-system.js";

export const usageWindowSchema = z.object({
  id: z.enum(["primary", "secondary", "tertiary"]),
  label: z.string().min(1),
  usedPercent: z.number().min(0).max(100),
  remainingPercent: z.number().min(0).max(100),
  windowMinutes: z.number().int().positive().nullable(),
  resetsAt: isoDateSchema.nullable(),
});

export const accountUsageSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  email: z.string().email().nullable(),
  plan: z.string().min(1).nullable(),
  windows: z.array(usageWindowSchema),
  resetCredits: z.array(resetCreditSchema).default([]),
});

export const providerUsageSchema = z.object({
  providerId: z.enum(["codex", "opencode", "claude"]),
  providerName: z.string().min(1),
  // `disabled` bedeutet: Die Limitüberwachung für diesen Anbieter ist über die
  // Einstellungen pauschal ausgeschaltet — kein Fehler, sondern eine bewusste Wahl.
  status: z.enum(["available", "partial", "unavailable", "disabled"]),
  updatedAt: isoDateSchema.nullable(),
  accounts: z.array(accountUsageSchema),
  error: z.object({ code: z.string().min(1), message: z.string().min(1) }).nullable(),
});

export const usageResponseSchema = z.object({
  providers: z.array(providerUsageSchema),
  fetchedAt: isoDateSchema,
  lastSuccessfulFetchAt: isoDateSchema.nullable(),
  cached: z.boolean(),
});

export const usageProviderIdSchema = z.enum(["codex", "opencode", "claude"]);

// Limitüberwachung je Werkzeug. Steht ein Anbieter auf false, werden seine
// Limitfenster weder abgerufen noch gespeichert und in der Oberfläche als
// deaktiviert ausgewiesen. Defaults: alle drei überwacht.
export const usageMonitoringSchema = z.object({
  codex: z.boolean().default(true),
  opencode: z.boolean().default(true),
  claude: z.boolean().default(true),
});

export const usageMonitoringResponseSchema = z.object({
  monitoring: usageMonitoringSchema,
});

export type UsageMonitoring = z.infer<typeof usageMonitoringSchema>;

export const usageDailyPointSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  cacheReadTokens: z.number().int().nonnegative(),
  cacheCreationTokens: z.number().int().nonnegative(),
  totalTokens: z.number().int().nonnegative(),
  totalCost: z.number().nonnegative(),
});

// Die Dashboard-Kachel zeigt Live-Limits plus die Tageskosten der letzten 30 Tage.
export const usageDashboardResponseSchema = z.object({
  live: usageResponseSchema,
  daily: z.array(usageDailyPointSchema),
  totals: z.object({
    totalTokens: z.number().int().nonnegative(),
    totalCost: z.number().nonnegative(),
    todayTokens: z.number().int().nonnegative(),
  }),
});

export type UsageWindow = z.infer<typeof usageWindowSchema>;

export type AccountUsage = z.infer<typeof accountUsageSchema>;

export type ProviderUsage = z.infer<typeof providerUsageSchema>;

export type UsageResponse = z.infer<typeof usageResponseSchema>;

export type UsageProviderId = z.infer<typeof usageProviderIdSchema>;

export type UsageDailyPoint = z.infer<typeof usageDailyPointSchema>;

export type UsageDashboardResponse = z.infer<typeof usageDashboardResponseSchema>;
