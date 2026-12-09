import { z } from "zod";

// Öffentliche Antwortverträge des Serverdaten-Dienstes. Clients parsen
// dieselben Schemas, damit ein Formatfehler sofort auffällt.

const isoDateSchema = z.iso.datetime({ offset: true });

export const serverDataStatusSchema = z.enum(["online", "degraded"]);

export const serverDataServiceStateSchema = z.enum(["active", "inactive", "error", "unknown"]);

export const serverDataServiceTypeSchema = z.enum(["systemd", "http"]);

export const serverDataServerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  hostname: z.string().min(1),
  platform: z.string(),
  distro: z.string(),
  release: z.string(),
  kernel: z.string(),
  architecture: z.string().min(1),
  uptimeSeconds: z.number().nonnegative(),
});

export const serverDataCpuSchema = z.object({
  brand: z.string(),
  physicalCores: z.number().int().nonnegative(),
  logicalCores: z.number().int().nonnegative(),
  usagePercent: z.number().min(0).max(100).nullable(),
  loadAverage: z.tuple([z.number(), z.number(), z.number()]),
  temperatureCelsius: z.number().nullable(),
  sampledAt: isoDateSchema,
});

export const serverDataMemorySchema = z.object({
  totalBytes: z.number().int().nonnegative().nullable(),
  usedBytes: z.number().int().nonnegative().nullable(),
  availableBytes: z.number().int().nonnegative().nullable(),
  swapTotalBytes: z.number().int().nonnegative().nullable(),
  swapUsedBytes: z.number().int().nonnegative().nullable(),
  sampledAt: isoDateSchema,
});

export const serverDataStorageSchema = z.object({
  mount: z.string().min(1),
  filesystem: z.string(),
  type: z.string(),
  totalBytes: z.number().int().nonnegative(),
  usedBytes: z.number().int().nonnegative(),
  availableBytes: z.number().int().nonnegative(),
  usedPercent: z.number().min(0).max(100),
});

export const serverDataServiceSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: serverDataServiceTypeSchema,
  state: serverDataServiceStateSchema,
  message: z.string().nullable(),
  checkedAt: isoDateSchema,
});

export const serverDataSnapshotSchema = z.object({
  schemaVersion: z.literal(1),
  status: serverDataStatusSchema,
  server: serverDataServerSchema,
  cpu: serverDataCpuSchema,
  memory: serverDataMemorySchema,
  storage: z.array(serverDataStorageSchema),
  services: z.array(serverDataServiceSchema),
  generatedAt: isoDateSchema,
  refreshSeconds: z.number().int().positive(),
  staleAfterSeconds: z.number().int().positive(),
  warnings: z.array(z.string().min(1)).max(20),
});

export const serverDataHealthSchema = z.object({
  status: z.literal("ok"),
  version: z.string().min(1),
  uptimeSeconds: z.number().nonnegative(),
  timestamp: isoDateSchema,
});

export const serverDataErrorCodeSchema = z.enum([
  "UNAUTHORIZED",
  "CORS_ORIGIN_FORBIDDEN",
  "METHOD_NOT_ALLOWED",
  "NOT_FOUND",
  "INTERNAL",
]);

export const serverDataErrorSchema = z.object({
  error: z.object({
    code: serverDataErrorCodeSchema,
    message: z.string().min(1),
    requestId: z.string().min(1),
  }),
});

export type ServerDataStatus = z.infer<typeof serverDataStatusSchema>;
export type ServerDataServiceState = z.infer<typeof serverDataServiceStateSchema>;
export type ServerDataServiceType = z.infer<typeof serverDataServiceTypeSchema>;
export type ServerDataServer = z.infer<typeof serverDataServerSchema>;
export type ServerDataCpu = z.infer<typeof serverDataCpuSchema>;
export type ServerDataMemory = z.infer<typeof serverDataMemorySchema>;
export type ServerDataStorage = z.infer<typeof serverDataStorageSchema>;
export type ServerDataService = z.infer<typeof serverDataServiceSchema>;
export type ServerDataSnapshot = z.infer<typeof serverDataSnapshotSchema>;
export type ServerDataHealth = z.infer<typeof serverDataHealthSchema>;
export type ServerDataErrorCode = z.infer<typeof serverDataErrorCodeSchema>;
export type ServerDataError = z.infer<typeof serverDataErrorSchema>;
