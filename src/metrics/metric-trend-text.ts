import type { Environment } from "../admin-api/AdminApiClient.js";
import type {
  FunnelTrendDay,
  MetricTrend,
  OneEventNameTrendDay,
  RatioTrendDay,
  RetentionTrendDay,
} from "../admin-api/metric-trends.js";
import type { Metric } from "../admin-api/metrics.js";
import { alignedColumns } from "../aligned-columns.js";
import { plural } from "../plural.js";
import { reachedDailyCapLines } from "../tracked-events/tracked-event-text.js";
import { utcMinute } from "../utc-minute.js";
import { metricLabel } from "./metric-label.js";
import { ONE_EVENT_METRIC_KINDS } from "./metric-words.js";

type MetricTrendRead = { metric: Metric; environment: Environment; dayCount: number };

type OneEventMetricKind = (typeof ONE_EVENT_METRIC_KINDS)[number];

const dividedBy = (dividend: number, divisor: number): number | null =>
  divisor === 0 ? null : dividend / divisor;

const formatShare = (value: number): string =>
  `${(value * 100).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;

const formatAverage = (value: number): string =>
  value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatTotal = (value: number): string => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

const cellOf = (value: number | null, format: (value: number) => string): string =>
  value === null ? "-" : format(value);

const COLUMN_OF_A_ONE_EVENT_KIND: {
  [Kind in OneEventMetricKind]: { header: string; cellOn: (day: OneEventNameTrendDay) => string };
} = {
  conversion: {
    header: "CONVERSION",
    cellOn: (day) => cellOf(dividedBy(day.contextsThatReported, day.contextsSeen), formatShare),
  },
  "count-per-context": {
    header: "COUNT PER CONTEXT",
    cellOn: (day) => cellOf(dividedBy(day.eventsWithAContext, day.contextsSeen), formatAverage),
  },
  "value-per-context": {
    header: "VALUE PER CONTEXT",
    cellOn: (day) => cellOf(dividedBy(day.valueSumOfEventsWithAContext, day.contextsSeen), formatAverage),
  },
};

const oneEventNameDayLines = (days: OneEventNameTrendDay[], metric: Metric): string[] => {
  const kindColumns = ONE_EVENT_METRIC_KINDS.filter((kind) => metric.kinds.includes(kind)).map(
    (kind) => COLUMN_OF_A_ONE_EVENT_KIND[kind],
  );
  return alignedColumns(
    [
      [
        "DAY",
        "CONTEXTS SEEN",
        ...kindColumns.map((column) => column.header),
        "EVENTS",
        "VALUE",
        "CONTEXTS THAT REPORTED",
      ],
      ...days.map((day) => [
        day.day,
        formatTotal(day.contextsSeen),
        ...kindColumns.map((column) => column.cellOn(day)),
        formatTotal(day.eventCount),
        formatTotal(day.valueSum),
        formatTotal(day.contextsThatReported),
      ]),
    ],
    ["left", "right", ...kindColumns.map(() => "right" as const), "right", "right", "right"],
  );
};

const ratioDayLines = (days: RatioTrendDay[]): string[] =>
  alignedColumns(
    [
      ["DAY", "RATIO", "NUMERATOR", "DENOMINATOR"],
      ...days.map((day) => [
        day.day,
        cellOf(dividedBy(day.numeratorTotal, day.denominatorTotal), formatAverage),
        formatTotal(day.numeratorTotal),
        formatTotal(day.denominatorTotal),
      ]),
    ],
    ["left", "right", "right", "right"],
  );

const funnelDayLines = (days: FunnelTrendDay[]): string[] =>
  alignedColumns(
    [
      ["DAY", "FUNNEL", "CONTEXTS THAT STARTED", "CONTEXTS THAT FINISHED"],
      ...days.map((day) => [
        day.day,
        cellOf(dividedBy(day.contextsThatFinished, day.contextsThatStarted), formatShare),
        formatTotal(day.contextsThatStarted),
        formatTotal(day.contextsThatFinished),
      ]),
    ],
    ["left", "right", "right", "right"],
  );

const contextsCanStillFinishLines = (days: FunnelTrendDay[]): string[] => {
  const firstDayContextsCanStillFinish = days.find((day) => !day.timeLimitHasPassed);
  return firstDayContextsCanStillFinish === undefined
    ? []
    : [
        `Contexts that started on ${firstDayContextsCanStillFinish.day} or later can still finish, ` +
          "so the share of those days can still rise.",
      ];
};

const retentionDayLines = (days: RetentionTrendDay[]): string[] =>
  alignedColumns(
    [
      ["DAY", "RETENTION", "CONTEXTS FIRST SEEN", "CONTEXTS THAT CAME BACK"],
      ...days.map((day) => [
        day.day,
        day.lastDayHasPassed
          ? cellOf(dividedBy(day.contextsThatCameBack, day.contextsFirstSeen), formatShare)
          : "-",
        formatTotal(day.contextsFirstSeen),
        formatTotal(day.contextsThatCameBack),
      ]),
    ],
    ["left", "right", "right", "right"],
  );

const shareNotShownYetLines = (days: RetentionTrendDay[]): string[] => {
  const firstDayWhoseShareIsNotShownYet = days.find((day) => !day.lastDayHasPassed);
  return firstDayWhoseShareIsNotShownYet === undefined
    ? []
    : [
        `The share of the days from ${firstDayWhoseShareIsNotShownYet.day} shows once their days of ` +
          "retention have passed and are counted.",
      ];
};

type TrendDays = { holdNumbers: boolean; dayLines: string[]; notesAfterTheDays: string[] };

const trendDaysOf = (trend: MetricTrend, metric: Metric): TrendDays => {
  switch (trend.definedBy) {
    case "event-name":
      return {
        holdNumbers: trend.days.some((day) => day.eventCount > 0),
        dayLines: oneEventNameDayLines(trend.days, metric),
        notesAfterTheDays: [],
      };
    case "ratio":
      return {
        holdNumbers: trend.days.some((day) => day.numeratorTotal > 0 || day.denominatorTotal > 0),
        dayLines: ratioDayLines(trend.days),
        notesAfterTheDays: [],
      };
    case "funnel":
      return {
        holdNumbers: trend.days.some((day) => day.contextsThatStarted > 0),
        dayLines: funnelDayLines(trend.days),
        notesAfterTheDays: [
          "A context that started counts as finished when it reaches the last step within " +
            `${trend.funnelTimeLimitDays} ${plural(trend.funnelTimeLimitDays, "day", "days")}.`,
          ...contextsCanStillFinishLines(trend.days),
        ],
      };
    case "retention":
      return {
        holdNumbers: trend.days.some((day) => day.contextsFirstSeen > 0),
        dayLines: retentionDayLines(trend.days),
        notesAfterTheDays: shareNotShownYetLines(trend.days),
      };
  }
};

const sectionsSeparatedByBlankLines = (sections: string[][]): string[] =>
  sections
    .filter((section) => section.length > 0)
    .flatMap((section, index) => (index === 0 ? section : ["", ...section]));

const countedUpToLines = (countedUpTo: string | null): string[] =>
  countedUpTo === null ? [] : [`Counted up to ${utcMinute(countedUpTo)}.`];

type TrendState = "counting-back" | "holds-no-numbers" | "holds-numbers";

const trendStateOf = (trend: MetricTrend, trendDays: TrendDays): TrendState => {
  if (!trend.countBackIsFinished) {
    return "counting-back";
  }
  return trendDays.holdNumbers ? "holds-numbers" : "holds-no-numbers";
};

const DAYS_A_NEW_METRIC_IS_COUNTED_BACK = 30;

const lastDaysWords = (dayCount: number): string => `the last ${dayCount} ${plural(dayCount, "day", "days")}`;

const sectionsAfterTheHeadline = (trend: MetricTrend, read: MetricTrendRead): string[][] => {
  const capsReachedLines = reachedDailyCapLines(trend.days.flatMap((day) => day.capsReached));
  const trendDays = trendDaysOf(trend, read.metric);
  switch (trendStateOf(trend, trendDays)) {
    case "counting-back":
      return [
        [
          "This metric's trend is still being counted back over the tracked events of the " +
            `${DAYS_A_NEW_METRIC_IS_COUNTED_BACK} days before it was created, usually within an hour.`,
        ],
      ];
    case "holds-no-numbers":
      return [
        [
          `${read.environment.slug} received none of this metric's events in ${lastDaysWords(read.dayCount)}.`,
        ],
        capsReachedLines,
      ];
    case "holds-numbers":
      return [trendDays.dayLines, trendDays.notesAfterTheDays, capsReachedLines];
  }
};

export const metricTrendLines = (trend: MetricTrend, read: MetricTrendRead): string[] =>
  sectionsSeparatedByBlankLines([
    [
      `${metricLabel(read.metric)} in ${read.environment.slug}, ${lastDaysWords(read.dayCount)}, in UTC days`,
      ...countedUpToLines(trend.countedUpTo),
    ],
    ...sectionsAfterTheHeadline(trend, read),
  ]);
