import * as v from "valibot";
import { ConfigUsageSchema } from "./config-usages.js";

const PrerequisiteSchema = v.object({
  configId: v.string(),
  configKey: v.optional(v.string()),
  operator: v.string(),
  targetValues: v.array(v.string()),
});

export type Prerequisite = v.InferOutput<typeof PrerequisiteSchema>;

export const prerequisitesSchemaEntries = {
  prerequisites: v.optional(v.array(PrerequisiteSchema), []),
  prerequisitesNotMetValue: v.optional(v.string()),
  prerequisitesNotMetVariationId: v.optional(v.string()),
};

export const ConfigInUseBodySchema = v.object({
  code: v.literal("CONFIG_IN_USE"),
  usages: v.array(ConfigUsageSchema),
});
