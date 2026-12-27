import {
  hasTypeConstraints,
  type ConfigWithTargetingRules,
  type EnumValues,
  type NumericBounds,
  type TargetingRulesInEnvironment,
  type TimespanRange,
} from "../admin-api/config-with-targeting-rules.js";
import type { Prerequisite } from "../admin-api/prerequisites.js";
import type { Variation } from "../admin-api/variations.js";
import { describeConfigUsage } from "../config-usage-text.js";
import { oldKeyLines } from "../old-key-lines.js";
import { plural } from "../plural.js";
import { describeRule, describeValue, type SegmentsById } from "../rule-sentences.js";

const boundsDescriptions = (bounds: NumericBounds | null | undefined): string[] => {
  const limits = [bounds?.min, bounds?.max].flatMap((bound) =>
    bound === undefined ? [] : [`${bound.relation} ${bound.value}`],
  );
  return limits.length === 0 ? [] : [limits.join(" and ")];
};

const enumValuesDescription = ({ valueType, values }: EnumValues): string =>
  valueType === "number" ? `one of the numbers ${values.join(", ")}` : `one of ${values.join(", ")}`;

const timespanRangeDescriptions = (range: TimespanRange): string[] => [
  `${range.min} to ${range.max} ${range.unit}`,
  ...(range.allowFractions ? ["fractions allowed"] : []),
];

const typeConstraintDescriptions = (config: ConfigWithTargetingRules): string[] => {
  if (!hasTypeConstraints(config)) {
    return [];
  }
  switch (config.type) {
    case "integer":
    case "float":
      return boundsDescriptions(config.typeOptions);
    case "enum":
      return [enumValuesDescription(config.typeOptions)];
    case "timespan":
      return timespanRangeDescriptions(config.typeOptions);
    case "url":
      return config.typeOptions?.secureOnly ? ["HTTPS only"] : [];
    case "json":
      return config.typeOptions?.useSchema ? ["checked against a JSON schema"] : [];
  }
};

export const availabilityDescription = (config: { client: boolean; server: boolean }): string => {
  if (config.client && config.server) {
    return "client and server SDKs";
  }
  if (config.client) {
    return "client-only";
  }
  if (config.server) {
    return "server-only";
  }
  return "served to no SDK";
};

const settingLines = (config: ConfigWithTargetingRules): string[] => [
  ...(config.description ? [`Description: ${config.description}`] : []),
  `Type: ${[config.type, ...typeConstraintDescriptions(config)].join(", ")}`,
  `Role: ${config.role}`,
  `Lifetime: ${config.lifetime}`,
  `Availability: ${availabilityDescription(config)}`,
  `Lifecycle state: ${config.state}`,
  ...(config.tags.length === 0 ? [] : [`Tags: ${config.tags.map((tag) => tag.name).join(", ")}`]),
];

const usageLines = (config: ConfigWithTargetingRules): string[] => {
  if (config.usages.length === 0) {
    return [];
  }
  const environmentSlugs = new Map(
    config.targets.map(({ environment }) => [environment.id, environment.slug]),
  );
  return [
    `Prerequisite of ${config.usages.length} ${plural(config.usages.length, "config", "configs")}:`,
    ...config.usages.map((usage) => `  ${describeConfigUsage(usage, environmentSlugs)}`),
  ];
};

export const environmentLabel = (environment: { slug: string; live: boolean }): string =>
  environment.live ? `${environment.slug} (live)` : environment.slug;

const prerequisiteLine = ({ configId, configKey, operator, targetValues }: Prerequisite): string => {
  const prerequisiteConfig = configKey === undefined ? configId : `${configKey} (${configId})`;
  return `Prerequisite: ${prerequisiteConfig} ${operator} ${targetValues.join(", ")}`;
};

const notMetValueLines = (
  { prerequisitesNotMetValue, prerequisitesNotMetVariationId }: TargetingRulesInEnvironment,
  variations: Variation[],
): string[] =>
  prerequisitesNotMetValue === undefined
    ? []
    : [
        `Not-met value: ${describeValue(prerequisitesNotMetValue, prerequisitesNotMetVariationId, variations)}`,
      ];

export const targetingRuleLines = (
  targetingRules: TargetingRulesInEnvironment,
  segments: SegmentsById,
  variations: Variation[],
): string[] => [
  environmentLabel(targetingRules.environment),
  ...targetingRules.prerequisites.map((prerequisite) => `  ${prerequisiteLine(prerequisite)}`),
  ...notMetValueLines(targetingRules, variations).map((line) => `  ${line}`),
  ...targetingRules.rules.map((rule, index) => `  ${index + 1}. ${describeRule(rule, segments, variations)}`),
  `  Default targeting rule: ${describeValue(targetingRules.defaultValue, targetingRules.defaultVariationId, variations)}`,
];

export const configText = (
  config: ConfigWithTargetingRules,
  requestedKey: string,
  segments: SegmentsById,
): string =>
  [
    ...oldKeyLines(requestedKey, config.key),
    config.key,
    ...settingLines(config).map((line) => `  ${line}`),
    ...usageLines(config).map((line) => `  ${line}`),
    ...config.targets.flatMap((targetingRules) => [
      "",
      ...targetingRuleLines(targetingRules, segments, config.variations),
    ]),
    "",
  ].join("\n");
