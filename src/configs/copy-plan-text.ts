import type { Project } from "../admin-api/AdminApiClient.js";
import type { CopyPlan } from "../admin-api/config-copy.js";
import { alignedColumns } from "../aligned-columns.js";
import { plural } from "../plural.js";
import { sameSlug } from "../same-slug.js";
import { environmentLabel } from "./config-text.js";

export type CopyMode = "copy" | "dry-run";

export type ConfigCopying = {
  sourceKey: string;
  sourceProject: Project;
  copyKey: string;
  destinationProject: Project;
};

type PlanWording = {
  headline: (copying: ConfigCopying) => string;
  rulesCopied: string;
  ruleOrPrerequisiteDropped: string;
  noPrerequisitesLeft: string;
  skippedSourceEnvironmentsHeading: string;
  tagCreated: string;
  tagSkipped: string;
};

const PLAN_WORDING: { [M in CopyMode]: PlanWording } = {
  copy: {
    headline: (copying) =>
      `Copied ${copying.sourceKey} in ${copying.sourceProject.slug} ` +
      `to ${copying.copyKey} in ${copying.destinationProject.slug}.`,
    rulesCopied: "copied",
    ruleOrPrerequisiteDropped: "dropped",
    noPrerequisitesLeft: "no prerequisites left, so the copy's rules apply to every context",
    skippedSourceEnvironmentsHeading: "Skipped source environments:",
    tagCreated: "created",
    tagSkipped: "skipped",
  },
  "dry-run": {
    headline: (copying) =>
      "Nothing was created: this is the plan for copying " +
      `${copying.sourceKey} in ${copying.sourceProject.slug} ` +
      `to ${copying.copyKey} in ${copying.destinationProject.slug}.`,
    rulesCopied: "would be copied",
    ruleOrPrerequisiteDropped: "would be dropped",
    noPrerequisitesLeft: "no prerequisites would be left, so the copy's rules would apply to every context",
    skippedSourceEnvironmentsHeading: "Source environments that would be skipped:",
    tagCreated: "would be created",
    tagSkipped: "would be skipped",
  },
};

type WordedPlan = { plan: CopyPlan; destinationProjectSlug: string; wording: PlanWording };

type PlannedEnvironment = CopyPlan["environments"][number];

type DroppedRule = PlannedEnvironment["droppedRules"][number];

type DroppedPrerequisite = PlannedEnvironment["droppedPrerequisites"][number];

const droppedRuleDescription = (wordedPlan: WordedPlan, droppedRule: DroppedRule): string =>
  `rule ${droppedRule.position} ${wordedPlan.wording.ruleOrPrerequisiteDropped}: ` +
  `${wordedPlan.destinationProjectSlug} has no segment ${droppedRule.segmentKey}`;

const DROPPED_PREREQUISITE_REASONS: Readonly<
  Record<string, (configKey: string, destinationProjectSlug: string) => string>
> = {
  "config-not-in-project": (configKey, destinationProjectSlug) =>
    `${destinationProjectSlug} has no config ${configKey}`,
  "type-differs": (configKey, destinationProjectSlug) =>
    `${configKey} in ${destinationProjectSlug} has another type`,
  "target-value-never-served": (configKey, destinationProjectSlug) =>
    `${configKey} in ${destinationProjectSlug} cannot serve every value the prerequisite tests`,
  "not-available-to-sdk-kind": (configKey, destinationProjectSlug) =>
    `${configKey} in ${destinationProjectSlug} is not available to every kind of SDK the copy is available to`,
  "chain-too-long": (_configKey, destinationProjectSlug) =>
    `it would make a chain of too many configs in ${destinationProjectSlug}`,
  "already-in-list": (configKey, destinationProjectSlug) =>
    `${configKey} in ${destinationProjectSlug} is already a prerequisite of the copy`,
};

const droppedPrerequisiteDescription = (
  { destinationProjectSlug, wording }: WordedPlan,
  { configKey, reason }: DroppedPrerequisite,
): string =>
  `prerequisite ${configKey} ${wording.ruleOrPrerequisiteDropped}: ` +
  (DROPPED_PREREQUISITE_REASONS[reason]?.(configKey, destinationProjectSlug) ?? reason);

const losesEveryPrerequisite = (environment: PlannedEnvironment): boolean =>
  environment.droppedPrerequisites.length > 0 && environment.prerequisitesCopied === 0;

const droppedDescriptions = (wordedPlan: WordedPlan, environment: PlannedEnvironment): string[] => [
  ...environment.droppedRules.map((droppedRule) => droppedRuleDescription(wordedPlan, droppedRule)),
  ...environment.droppedPrerequisites.map((droppedPrerequisite) =>
    droppedPrerequisiteDescription(wordedPlan, droppedPrerequisite),
  ),
  ...(losesEveryPrerequisite(environment) ? [wordedPlan.wording.noPrerequisitesLeft] : []),
];

const environmentColumnsOf = (wordedPlan: WordedPlan, environment: PlannedEnvironment): string[] => {
  const descriptions = droppedDescriptions(wordedPlan, environment);
  return [
    environmentLabel(environment),
    `from ${environment.sourceSlug}`,
    `${environment.rulesCopied} ${plural(environment.rulesCopied, "rule", "rules")} ${wordedPlan.wording.rulesCopied}`,
    ...(descriptions.length === 0 ? [] : [descriptions.join("; ")]),
  ];
};

type SkippedSourceEnvironmentReason =
  | { reason: "no-destination-environment" }
  | { reason: "destination-copies-another-source"; destinationEnvironment: PlannedEnvironment };

const skippedSourceEnvironmentReasonOf = (plan: CopyPlan, slug: string): SkippedSourceEnvironmentReason => {
  const destinationEnvironment = plan.environments.find((environment) => sameSlug(environment.slug, slug));
  return destinationEnvironment === undefined
    ? { reason: "no-destination-environment" }
    : { reason: "destination-copies-another-source", destinationEnvironment };
};

const skippedSourceEnvironmentDescription = (
  destinationProjectSlug: string,
  slug: string,
  skipped: SkippedSourceEnvironmentReason,
): string => {
  switch (skipped.reason) {
    case "no-destination-environment":
      return `${destinationProjectSlug} has no environment with this slug; create it there to copy its rules`;
    case "destination-copies-another-source":
      return (
        `${skipped.destinationEnvironment.slug} in ${destinationProjectSlug} copies from ` +
        `${skipped.destinationEnvironment.sourceSlug} instead; ` +
        `--environment ${skipped.destinationEnvironment.slug}=${slug} copies this one`
      );
  }
};

const skippedSourceEnvironmentRowsOf = ({ plan, destinationProjectSlug }: WordedPlan): string[][] =>
  plan.skippedSourceEnvironments.map((slug) => [
    slug,
    skippedSourceEnvironmentDescription(
      destinationProjectSlug,
      slug,
      skippedSourceEnvironmentReasonOf(plan, slug),
    ),
  ]);

const tagRowsOf = ({ plan, wording }: WordedPlan): string[][] => [
  ...plan.tags.matched.map((name) => [name, "matched"]),
  ...plan.tags.created.map((name) => [name, wording.tagCreated]),
  ...plan.tags.skipped.map((name) => [name, `${wording.tagSkipped}: the API token cannot create tags`]),
];

const sectionLines = (heading: string, rows: string[][]): string[] =>
  rows.length === 0 ? [] : [heading, ...alignedColumns(rows).map((line) => `  ${line}`)];

export const copyPlanText = (copying: ConfigCopying, plan: CopyPlan, mode: CopyMode): string => {
  const wordedPlan = {
    plan,
    destinationProjectSlug: copying.destinationProject.slug,
    wording: PLAN_WORDING[mode],
  };
  return [
    wordedPlan.wording.headline(copying),
    ...sectionLines(
      "Environments:",
      plan.environments.map((environment) => environmentColumnsOf(wordedPlan, environment)),
    ),
    ...sectionLines(
      wordedPlan.wording.skippedSourceEnvironmentsHeading,
      skippedSourceEnvironmentRowsOf(wordedPlan),
    ),
    ...sectionLines("Tags:", tagRowsOf(wordedPlan)),
    "",
  ].join("\n");
};
