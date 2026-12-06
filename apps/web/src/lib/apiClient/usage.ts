import {
  commandsResponseSchema,
  usageDashboardResponseSchema,
  usageResponseSchema,
} from "@wrapt/contracts";
import { request } from "./transport.js";

export const usageApi = {
  commands: (signal?: AbortSignal) => request("/commands", commandsResponseSchema, signal),
  usage: (signal?: AbortSignal) => request("/usage", usageResponseSchema, signal),
  usageDashboard: (signal?: AbortSignal) => request("/usage/dashboard", usageDashboardResponseSchema, signal),
};
