import type { Environment } from "../admin-api/AdminApiClient.js";
import type {
  ApplicationEventCount,
  Breakdowns,
  Bucket,
  NameTotals,
  ReachedDailyCap,
  SdkEventCount,
  TrackedEventCounts,
  TrackedEventTotals,
} from "../admin-api/tracked-events.js";
import {
  alignedColumns,
  alignedListing,
  type ColumnAlignment,
  type ListingOptions,
} from "../aligned-columns.js";
import { formatCount } from "../format-count.js";
import { plural } from "../plural.js";
import { utcDay } from "../utc-day.js";
import { utcHoursAndMinutes, utcMinute } from "../utc-minute.js";
import type { SdkKeyKindSelection } from "./sdk-key-kind-selection.js";
import type { BucketUnit, TrackedEventWindow } from "./tracked-event-window.js";

export type CountedTrackedEvents = {
  environment: Environment;
  window: TrackedEventWindow;
  sdkKeyKind: SdkKeyKindSelection;
};

const sectionsSeparatedByBlankLines = (sections: string[][]): string[] =>
  sections
    .filter((section) => section.length > 0)
    .flatMap((section, index) => (index === 0 ? section : ["", ...section]));

const eventCountWords = (eventCount: number): string =>
  `${formatCount(eventCount)} ${plural(eventCount, "event", "events")}`;

const otherNamesSentence = (otherNamesEventCount: number): string =>
  `Other names, less received, are counted together: ${eventCountWords(otherNamesEventCount)}.`;

const NAME_TOTALS_HEADER_ROW = ["NAME", "EVENTS", "WITH A CONTEXT", "LAST RECEIVED", "METRICS"];

const NAME_TOTALS_COLUMN_ALIGNMENTS: ColumnAlignment[] = ["left", "right", "right", "left", "left"];

const metricCountCells = (metricIds: string[]): string[] =>
  metricIds.length === 0 ? [] : [String(metricIds.length)];

const nameTotalsColumnsOf = (nameTotals: NameTotals): string[] => [
  nameTotals.name,
  formatCount(nameTotals.eventCount),
  formatCount(nameTotals.eventsWithAContext),
  utcMinute(nameTotals.lastReceivedAt),
  ...metricCountCells(nameTotals.metricIds),
];

const NO_TRACKED_EVENTS_SENTENCE: {
  [Selection in SdkKeyKindSelection]: (counted: CountedTrackedEvents) => string;
} = {
  client: (counted) =>
    `${counted.environment.slug} has received no tracked events from client SDK keys in the ${counted.window.words}.`,
  server: (counted) =>
    `${counted.environment.slug} has received no tracked events from server SDK keys in the ${counted.window.words}.`,
  both: (counted) =>
    `${counted.environment.slug} has received no tracked events in the ${counted.window.words}.`,
};

type NameListing = "names" | "other-names-only" | "nothing-received";

const nameListingOf = (totals: TrackedEventTotals): NameListing => {
  if (totals.names.length > 0) {
    return "names";
  }
  return totals.otherNamesEventCount > 0 ? "other-names-only" : "nothing-received";
};

const nameListingLines = (
  totals: TrackedEventTotals,
  counted: CountedTrackedEvents,
  options: ListingOptions,
): string[] => {
  switch (nameListingOf(totals)) {
    case "names":
      return alignedListing(
        NAME_TOTALS_HEADER_ROW,
        totals.names.map(nameTotalsColumnsOf),
        options,
        NAME_TOTALS_COLUMN_ALIGNMENTS,
      );
    case "other-names-only":
      return [];
    case "nothing-received":
      return [NO_TRACKED_EVENTS_SENTENCE[counted.sdkKeyKind](counted)];
  }
};

const otherNamesLines = (otherNamesEventCount: number): string[] =>
  otherNamesEventCount === 0 ? [] : [otherNamesSentence(otherNamesEventCount)];

const reachedDailyCapLine = (reachedDailyCap: ReachedDailyCap): string =>
  `The daily cap of tracked events from ${reachedDailyCap.sdkKeyKind} SDK keys was reached on ` +
  `${utcDay(reachedDailyCap.reachedAt)} at ${utcHoursAndMinutes(reachedDailyCap.reachedAt)} UTC.`;

const EVENTS_DROPPED_AFTER_A_CAP =
  "Events reported after a cap is reached are dropped until that day ends in UTC, and are not counted here.";

const reachedDailyCapLines = (totals: TrackedEventTotals): string[] => {
  const reachedDailyCaps = totals.cappedDays.flatMap((cappedDay) => cappedDay.capsReached);
  return reachedDailyCaps.length === 0
    ? []
    : [...reachedDailyCaps.map(reachedDailyCapLine), EVENTS_DROPPED_AFTER_A_CAP];
};

export const trackedEventTotalsLines = (
  totals: TrackedEventTotals,
  counted: CountedTrackedEvents,
  options: ListingOptions,
): string[] =>
  sectionsSeparatedByBlankLines([
    nameListingLines(totals, counted, options),
    [...otherNamesLines(totals.otherNamesEventCount), ...reachedDailyCapLines(totals)],
  ]);

const COUNTS_HEADLINE: {
  [Selection in SdkKeyKindSelection]: (eventName: string, counted: CountedTrackedEvents) => string;
} = {
  client: (eventName, counted) =>
    `${eventName} in ${counted.environment.slug}, ${counted.window.words}, from client SDK keys`,
  server: (eventName, counted) =>
    `${eventName} in ${counted.environment.slug}, ${counted.window.words}, from server SDK keys`,
  both: (eventName, counted) => `${eventName} in ${counted.environment.slug}, ${counted.window.words}`,
};

const metricCountLine = (metricIds: string[]): string =>
  metricIds.length === 0
    ? "Read by no metric"
    : `Read by ${metricIds.length} ${plural(metricIds.length, "metric", "metrics")}`;

const otherNamesMayIncludeLines = (eventName: string, otherNamesEventCount: number): string[] =>
  otherNamesEventCount === 0
    ? []
    : [`${otherNamesSentence(otherNamesEventCount)} ${eventName} may be among them.`];

const LABEL_AND_COUNT_ALIGNMENTS: ColumnAlignment[] = ["left", "right"];

const BUCKET_TABLES: { [Unit in BucketUnit]: { header: string; labelOf: (start: string) => string } } = {
  hour: { header: "HOUR", labelOf: utcMinute },
  day: { header: "DAY", labelOf: utcDay },
};

const bucketTableLines = (buckets: Bucket[], unit: BucketUnit): string[] => {
  const table = BUCKET_TABLES[unit];
  return alignedColumns(
    [
      [table.header, "EVENTS"],
      ...buckets.map((bucket) => [table.labelOf(bucket.start), formatCount(bucket.eventCount)]),
    ],
    LABEL_AND_COUNT_ALIGNMENTS,
  );
};

const countsInTheWindowLines = (
  eventName: string,
  counts: TrackedEventCounts,
  counted: CountedTrackedEvents,
): string[] =>
  counts.lastReceivedAt === null
    ? [
        "No events",
        ...otherNamesMayIncludeLines(eventName, counts.otherNamesEventCount),
        metricCountLine(counts.metricIds),
      ]
    : [
        `${eventCountWords(counts.eventCount)}, ${formatCount(counts.eventsWithAContext)} with a context, ` +
          `last received ${utcMinute(counts.lastReceivedAt)}`,
        metricCountLine(counts.metricIds),
        "",
        ...bucketTableLines(counts.buckets, counted.window.bucketUnit),
      ];

const applicationOrSdkLabel = (name: string | null, version: string | null): string => {
  if (name === null) {
    return "Unknown";
  }
  return version === null ? name : `${name} ${version}`;
};

const applicationRowOf = (count: ApplicationEventCount): string[] => [
  applicationOrSdkLabel(count.appName, count.appVersion),
  formatCount(count.eventCount),
];

const sdkRowOf = (count: SdkEventCount): string[] => [
  applicationOrSdkLabel(count.sdkName, count.sdkVersion),
  formatCount(count.eventCount),
];

const otherVersionsRows = (otherEventCount: number): string[][] =>
  otherEventCount === 0 ? [] : [["Other versions", formatCount(otherEventCount)]];

const breakdownSectionLines = (heading: string, rows: string[][], otherEventCount: number): string[] => [
  heading,
  ...alignedColumns([...rows, ...otherVersionsRows(otherEventCount)], LABEL_AND_COUNT_ALIGNMENTS),
];

const receivedNoRecentEvents = (breakdowns: Breakdowns): boolean =>
  breakdowns.byApplication.mostReceived.length === 0 && breakdowns.bySdk.mostReceived.length === 0;

const breakdownLines = (eventName: string, breakdowns: Breakdowns): string[] => {
  const recentWindowWords = `last ${breakdowns.windowHours} hours`;
  if (receivedNoRecentEvents(breakdowns)) {
    return [`By application and by SDK: no ${eventName} events in the ${recentWindowWords}.`];
  }
  return [
    ...breakdownSectionLines(
      `By application, ${recentWindowWords}`,
      breakdowns.byApplication.mostReceived.map(applicationRowOf),
      breakdowns.byApplication.otherEventCount,
    ),
    "",
    ...breakdownSectionLines(
      `By SDK, ${recentWindowWords}`,
      breakdowns.bySdk.mostReceived.map(sdkRowOf),
      breakdowns.bySdk.otherEventCount,
    ),
  ];
};

export const trackedEventCountsLines = (
  eventName: string,
  counts: TrackedEventCounts,
  counted: CountedTrackedEvents,
): string[] => [
  COUNTS_HEADLINE[counted.sdkKeyKind](eventName, counted),
  ...countsInTheWindowLines(eventName, counts, counted),
  "",
  ...breakdownLines(eventName, counts.breakdowns),
];
