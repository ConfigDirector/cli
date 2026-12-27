import * as v from "valibot";

export const ConfigUsageSchema = v.object({
  configKey: v.string(),
  environmentIds: v.array(v.string()),
});

export type ConfigUsage = v.InferOutput<typeof ConfigUsageSchema>;
