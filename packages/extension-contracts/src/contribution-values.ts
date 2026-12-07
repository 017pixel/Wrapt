import { z } from "zod";
import { contributionIdSchema } from "./ids.js";
import { boundedTextSchema } from "./text-validation.js";

export { containsControlCharacter } from "./text-validation.js";

export const CONTRIBUTION_TITLE_MAX_LENGTH = 120;
export const CONTRIBUTION_DESCRIPTION_MAX_LENGTH = 500;
export const CONTRIBUTION_CATEGORY_MAX_LENGTH = 80;
export const COMMAND_CONTRIBUTIONS_MAX_COUNT = 256;
export const PAGE_CONTRIBUTIONS_MAX_COUNT = 128;
export const ROUTE_CONTRIBUTIONS_MAX_COUNT = 128;
export const NAVIGATION_CONTRIBUTIONS_MAX_COUNT = 256;
export const DASHBOARD_CONTRIBUTIONS_MAX_COUNT = 256;
export const ROUTE_ALIASES_MAX_COUNT = 16;
export const ROUTE_PATH_MAX_LENGTH = 256;
export const NAVIGATION_ORDER_MIN = 0;
export const NAVIGATION_ORDER_MAX = 10_000;
export const DASHBOARD_ORDER_MIN = 0;
export const DASHBOARD_ORDER_MAX = 10_000;
export const DASHBOARD_REFRESH_INTERVAL_MIN_MS = 1_000;
export const DASHBOARD_REFRESH_INTERVAL_MAX_MS = 600_000;

export const contributionTitleSchema = boundedTextSchema(
  CONTRIBUTION_TITLE_MAX_LENGTH,
  "Der Titel",
);
export const contributionDescriptionSchema = boundedTextSchema(
  CONTRIBUTION_DESCRIPTION_MAX_LENGTH,
  "Die Beschreibung",
);
export const contributionCategorySchema = boundedTextSchema(
  CONTRIBUTION_CATEGORY_MAX_LENGTH,
  "Die Kategorie",
);

// `extension` verwendet das sichere lokale Manifest-Icon. Eine namespaced ID wird später
// durch den UI-Entrypoint gegen die kontrollierte Icon Registry aufgelöst.
export const contributionIconReferenceSchema = z.union([
  z.literal("extension"),
  contributionIdSchema,
]);
export type ContributionIconReference = z.infer<
  typeof contributionIconReferenceSchema
>;
