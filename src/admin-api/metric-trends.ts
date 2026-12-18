import * as v from "valibot";

export type MetricTrendQuery = { firstDay: string; lastDay: string; funnelTimeLimitDays: number | undefined };

const ReachedDailyCapSchema = v.object({
  sdkKeyKind: v.string(),
  reachedAt: v.pipe(v.string(), v.isoTimestamp()),
});

const TrendDayEntries = { day: v.string(), capsReached: v.array(ReachedDailyCapSchema) };

const OneEventNameTrendDaySchema = v.object({
  ...TrendDayEntries,
  contextsSeen: v.number(),
  eventCount: v.number(),
  valueSum: v.number(),
  eventsWithAContext: v.number(),
  valueSumOfEventsWithAContext: v.number(),
  contextsThatReported: v.number(),
});

export type OneEventNameTrendDay = v.InferOutput<typeof OneEventNameTrendDaySchema>;

const RatioTrendDaySchema = v.object({
  ...TrendDayEntries,
  numeratorTotal: v.number(),
  denominatorTotal: v.number(),
});

export type RatioTrendDay = v.InferOutput<typeof RatioTrendDaySchema>;

const FunnelTrendDaySchema = v.object({
  ...TrendDayEntries,
  contextsThatStarted: v.number(),
  contextsThatFinished: v.number(),
  timeLimitHasPassed: v.boolean(),
});

export type FunnelTrendDay = v.InferOutput<typeof FunnelTrendDaySchema>;

const RetentionTrendDaySchema = v.object({
  ...TrendDayEntries,
  contextsFirstSeen: v.number(),
  contextsThatCameBack: v.number(),
  lastDayHasPassed: v.boolean(),
});

export type RetentionTrendDay = v.InferOutput<typeof RetentionTrendDaySchema>;

const TrendEntries = {
  countedUpTo: v.nullable(v.pipe(v.string(), v.isoTimestamp())),
  countBackIsFinished: v.boolean(),
};

export const MetricTrendSchema = v.variant("definedBy", [
  v.object({
    definedBy: v.literal("event-name"),
    ...TrendEntries,
    days: v.array(OneEventNameTrendDaySchema),
  }),
  v.object({
    definedBy: v.literal("ratio"),
    ...TrendEntries,
    days: v.array(RatioTrendDaySchema),
  }),
  v.object({
    definedBy: v.literal("funnel"),
    ...TrendEntries,
    funnelTimeLimitDays: v.number(),
    days: v.array(FunnelTrendDaySchema),
  }),
  v.object({
    definedBy: v.literal("retention"),
    ...TrendEntries,
    days: v.array(RetentionTrendDaySchema),
  }),
]);

export type MetricTrend = v.InferOutput<typeof MetricTrendSchema>;
