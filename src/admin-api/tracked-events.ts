import * as v from "valibot";
import type { SdkKeyKindSelection } from "../tracked-events/sdk-key-kind-selection.js";

const TimestampSchema = v.pipe(v.string(), v.isoTimestamp());

export type TrackedEventsQuery = { windowHours: number; timezone: "UTC"; sdkKeyKind: SdkKeyKindSelection };

const NameTotalsSchema = v.object({
  name: v.string(),
  eventCount: v.number(),
  eventsWithAContext: v.number(),
  lastReceivedAt: TimestampSchema,
  metricIds: v.array(v.string()),
});

export type NameTotals = v.InferOutput<typeof NameTotalsSchema>;

const ReachedDailyCapSchema = v.object({ sdkKeyKind: v.string(), reachedAt: TimestampSchema });

export type ReachedDailyCap = v.InferOutput<typeof ReachedDailyCapSchema>;

export const TrackedEventTotalsSchema = v.object({
  names: v.array(NameTotalsSchema),
  otherNamesEventCount: v.number(),
  cappedDays: v.array(v.object({ capsReached: v.array(ReachedDailyCapSchema) })),
});

export type TrackedEventTotals = v.InferOutput<typeof TrackedEventTotalsSchema>;

const BucketSchema = v.object({ start: TimestampSchema, eventCount: v.number() });

export type Bucket = v.InferOutput<typeof BucketSchema>;

const ApplicationEventCountSchema = v.object({
  appName: v.nullable(v.string()),
  appVersion: v.nullable(v.string()),
  eventCount: v.number(),
});

export type ApplicationEventCount = v.InferOutput<typeof ApplicationEventCountSchema>;

const SdkEventCountSchema = v.object({
  sdkName: v.nullable(v.string()),
  sdkVersion: v.nullable(v.string()),
  eventCount: v.number(),
});

export type SdkEventCount = v.InferOutput<typeof SdkEventCountSchema>;

const BreakdownsSchema = v.object({
  windowHours: v.number(),
  byApplication: v.object({
    mostReceived: v.array(ApplicationEventCountSchema),
    otherEventCount: v.number(),
  }),
  bySdk: v.object({ mostReceived: v.array(SdkEventCountSchema), otherEventCount: v.number() }),
});

export type Breakdowns = v.InferOutput<typeof BreakdownsSchema>;

export const TrackedEventCountsSchema = v.object({
  eventCount: v.number(),
  eventsWithAContext: v.number(),
  lastReceivedAt: v.nullable(TimestampSchema),
  buckets: v.array(BucketSchema),
  metricIds: v.array(v.string()),
  otherNamesEventCount: v.number(),
  breakdowns: BreakdownsSchema,
});

export type TrackedEventCounts = v.InferOutput<typeof TrackedEventCountsSchema>;
