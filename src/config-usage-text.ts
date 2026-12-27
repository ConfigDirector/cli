import type { ConfigUsage } from "./admin-api/config-usages.js";

export const describeConfigUsage = (
  usage: ConfigUsage,
  environmentSlugs: ReadonlyMap<string, string>,
): string => {
  const environmentNames = usage.environmentIds.map(
    (environmentId) => environmentSlugs.get(environmentId) ?? environmentId,
  );
  return `${usage.configKey} in ${environmentNames.join(", ")}`;
};
