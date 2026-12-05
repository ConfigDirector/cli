export const TRACKED_EVENT_WINDOW_NAMES = ["8h", "24h", "48h", "7d", "30d"] as const;

export type TrackedEventWindowName = (typeof TRACKED_EVENT_WINDOW_NAMES)[number];

export const DEFAULT_TRACKED_EVENT_WINDOW_NAME: TrackedEventWindowName = "7d";

export type BucketUnit = "hour" | "day";

export type TrackedEventWindow = { hours: number; bucketUnit: BucketUnit; words: string };

const TRACKED_EVENT_WINDOWS: { [Name in TrackedEventWindowName]: TrackedEventWindow } = {
  "8h": { hours: 8, bucketUnit: "hour", words: "last 8 hours" },
  "24h": { hours: 24, bucketUnit: "hour", words: "last 24 hours" },
  "48h": { hours: 48, bucketUnit: "hour", words: "last 48 hours" },
  "7d": { hours: 168, bucketUnit: "day", words: "last 7 days" },
  "30d": { hours: 720, bucketUnit: "day", words: "last 30 days" },
};

export const trackedEventWindowNamed = (name: TrackedEventWindowName): TrackedEventWindow =>
  TRACKED_EVENT_WINDOWS[name];
