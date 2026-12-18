import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { run } from "../src/run.js";
import { projectPath, requestLinesOf, startBrowseAdminApi } from "./support/browse-admin-api.js";
import { productionEnvironment } from "./support/evaluate-admin-api.js";
import { createSandbox } from "./support/sandbox.js";
import { webApp } from "./support/scan-admin-api.js";

const runMetricsCommand = async (baseUrl: string, commandLineArguments: string[]) => {
  const sandbox = await createSandbox();
  const invocation = sandbox.invocation({
    commandLineArguments: [
      "metrics",
      ...commandLineArguments,
      "--project",
      "web-app",
      "--token",
      "cd_flag_token",
    ],
    environmentVariables: { CONFIGDIRECTOR_BASE_URL: baseUrl },
  });

  const exitCode = await run(invocation);

  return { exitCode, stdout: invocation.stdout.text(), stderr: invocation.stderr.text() };
};

const metricOf = (overrides: object) => ({
  id: "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f",
  projectId: webApp.id,
  eventName: "checkout_completed",
  filter: null,
  valueField: null,
  ratio: null,
  funnel: null,
  retention: null,
  description: null,
  direction: "higher-is-better",
  kinds: ["conversion"],
  usages: [],
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: "2026-11-01T10:00:00.000Z",
  ...overrides,
});

const checkoutCompleted = metricOf({ kinds: ["conversion", "count-per-context", "value-per-context"] });

const revenuePerOrder = metricOf({
  id: "5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d",
  eventName: null,
  ratio: {
    numerator: { eventName: "order_completed", adds: "value", filter: null, valueField: null },
    denominator: { eventName: "order_completed", adds: "events", filter: null, valueField: null },
  },
  kinds: ["ratio"],
});

const cartToPurchase = metricOf({
  id: "6b7c8d9e-0f1a-4b2c-9d3e-4f5a6b7c8d9e",
  eventName: null,
  funnel: {
    steps: [
      { eventName: "cart_viewed", filter: null },
      { eventName: "checkout_started", filter: null },
      { eventName: "checkout_completed", filter: null },
    ],
  },
  kinds: ["funnel"],
});

const nextDayReturns = metricOf({
  id: "7c8d9e0f-1a2b-4c3d-8e4f-5a6b7c8d9e0f",
  eventName: null,
  retention: { eventName: "app_opened", filter: null, firstDay: 1, lastDay: 1 },
  kinds: ["retention"],
});

const metricsNamed = (eventName: string) => `/metrics?${new URLSearchParams({ eventName })}`;

const trendPath = (metricId: string, query: string) =>
  `/environments/${productionEnvironment.id}/metrics/${metricId}/trend?${query}`;

const noCapsReached: object[] = [];

const checkoutCompletedTrend = {
  definedBy: "event-name",
  metricId: checkoutCompleted.id,
  environmentId: productionEnvironment.id,
  firstDay: "2026-12-07",
  lastDay: "2026-12-09",
  countedUpTo: "2026-12-09T09:30:00.000Z",
  firstDayCounted: "2026-10-02",
  countBackIsFinished: true,
  days: [
    {
      day: "2026-12-07",
      contextsSeen: 4,
      capsReached: noCapsReached,
      eventCount: 4,
      valueSum: 100,
      eventsWithAContext: 3,
      valueSumOfEventsWithAContext: 90,
      contextsThatReported: 2,
    },
    {
      day: "2026-12-08",
      contextsSeen: 0,
      capsReached: noCapsReached,
      eventCount: 0,
      valueSum: 0,
      eventsWithAContext: 0,
      valueSumOfEventsWithAContext: 0,
      contextsThatReported: 0,
    },
    {
      day: "2026-12-09",
      contextsSeen: 3,
      capsReached: noCapsReached,
      eventCount: 1,
      valueSum: 12.5,
      eventsWithAContext: 1,
      valueSumOfEventsWithAContext: 12.5,
      contextsThatReported: 1,
    },
  ],
};

const trendEntries = {
  environmentId: productionEnvironment.id,
  firstDay: "2026-12-07",
  lastDay: "2026-12-09",
  countedUpTo: "2026-12-09T09:30:00.000Z",
  firstDayCounted: "2026-10-02",
  countBackIsFinished: true,
};

const revenuePerOrderTrend = {
  definedBy: "ratio",
  metricId: revenuePerOrder.id,
  ...trendEntries,
  days: [
    {
      day: "2026-12-07",
      contextsSeen: 4,
      capsReached: noCapsReached,
      numeratorTotal: 250.5,
      denominatorTotal: 3,
    },
    {
      day: "2026-12-08",
      contextsSeen: 0,
      capsReached: noCapsReached,
      numeratorTotal: 0,
      denominatorTotal: 0,
    },
    {
      day: "2026-12-09",
      contextsSeen: 11,
      capsReached: noCapsReached,
      numeratorTotal: 1200,
      denominatorTotal: 8,
    },
  ],
};

const cartToPurchaseTrendWithinOneDay = {
  definedBy: "funnel",
  metricId: cartToPurchase.id,
  ...trendEntries,
  funnelTimeLimitDays: 1,
  days: [
    {
      day: "2026-12-07",
      contextsSeen: 9,
      capsReached: noCapsReached,
      contextsThatStarted: 5,
      contextsThatFinished: 2,
      timeLimitHasPassed: true,
    },
    {
      day: "2026-12-08",
      contextsSeen: 6,
      capsReached: noCapsReached,
      contextsThatStarted: 4,
      contextsThatFinished: 1,
      timeLimitHasPassed: false,
    },
    {
      day: "2026-12-09",
      contextsSeen: 2,
      capsReached: noCapsReached,
      contextsThatStarted: 0,
      contextsThatFinished: 0,
      timeLimitHasPassed: false,
    },
  ],
};

const nextDayReturnsTrend = {
  definedBy: "retention",
  metricId: nextDayReturns.id,
  ...trendEntries,
  days: [
    {
      day: "2026-12-07",
      contextsSeen: 14,
      capsReached: noCapsReached,
      contextsFirstSeen: 10,
      contextsThatCameBack: 3,
      lastDayHasPassed: true,
    },
    {
      day: "2026-12-08",
      contextsSeen: 12,
      capsReached: noCapsReached,
      contextsFirstSeen: 8,
      contextsThatCameBack: 2,
      lastDayHasPassed: false,
    },
    {
      day: "2026-12-09",
      contextsSeen: 5,
      capsReached: noCapsReached,
      contextsFirstSeen: 3,
      contextsThatCameBack: 0,
      lastDayHasPassed: false,
    },
  ],
};

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

const daysWithoutEventsFrom = (firstDay: string, dayCount: number) =>
  Array.from({ length: dayCount }, (_, index) => ({
    day: new Date(Date.parse(firstDay) + index * DAY_IN_MILLISECONDS)
      .toISOString()
      .slice(0, "yyyy-mm-dd".length),
    contextsSeen: 0,
    capsReached: noCapsReached,
    eventCount: 0,
    valueSum: 0,
    eventsWithAContext: 0,
    valueSumOfEventsWithAContext: 0,
    contextsThatReported: 0,
  }));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-09T09:41:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("metrics trend", () => {
  it("prints one line per UTC day with the metric's contexts seen, the kinds it reports, then its events, value and contexts that reported", async () => {
    const adminApi = await startBrowseAdminApi({
      [metricsNamed("checkout_completed")]: { status: 200, body: [checkoutCompleted] },
      [trendPath(checkoutCompleted.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: checkoutCompletedTrend,
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "checkout_completed",
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "checkout_completed in production, the last 3 days, in UTC days",
      "Counted up to 2026-12-09 09:30 UTC.",
      "",
      "DAY          CONTEXTS SEEN   CONVERSION   COUNT PER CONTEXT   VALUE PER CONTEXT   EVENTS   VALUE   CONTEXTS THAT REPORTED",
      "2026-12-07               4          50%                0.75               22.50        4     100                        2",
      "2026-12-08               0            -                   -                   -        0       0                        0",
      "2026-12-09               3        33.3%                0.33                4.17        1    12.5                        1",
      "",
    ]);
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `GET ${projectPath(metricsNamed("checkout_completed"))}`,
      `GET ${projectPath("/environments")}`,
      `GET ${projectPath(trendPath(checkoutCompleted.id, "firstDay=2026-12-07&lastDay=2026-12-09"))}`,
    ]);
  });

  it("leaves out the columns of the kinds the metric does not report", async () => {
    const valuePerCheckout = metricOf({ kinds: ["value-per-context"] });
    const adminApi = await startBrowseAdminApi({
      [`/metrics/${valuePerCheckout.id}`]: { status: 200, body: valuePerCheckout },
      [trendPath(valuePerCheckout.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: checkoutCompletedTrend,
      },
    });

    const { exitCode, stdout } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      valuePerCheckout.id,
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n").slice(3)).toEqual([
      "DAY          CONTEXTS SEEN   VALUE PER CONTEXT   EVENTS   VALUE   CONTEXTS THAT REPORTED",
      "2026-12-07               4               22.50        4     100                        2",
      "2026-12-08               0                   -        0       0                        0",
      "2026-12-09               3                4.17        1    12.5                        1",
      "",
    ]);
  });

  it("prints the trend as the API returned it, and nothing else, with --json", async () => {
    const adminApi = await startBrowseAdminApi({
      [metricsNamed("checkout_completed")]: { status: 200, body: [checkoutCompleted] },
      [trendPath(checkoutCompleted.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: { ...checkoutCompletedTrend, addedByALaterApi: { reason: "kept" } },
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "checkout_completed",
      "--environment",
      "production",
      "--days",
      "3",
      "--json",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(JSON.parse(stdout)).toEqual({ ...checkoutCompletedTrend, addedByALaterApi: { reason: "kept" } });
  });

  it("names each daily cap of tracked events reached on a day of the trend by its SDK key kind and when it was reached", async () => {
    const [monday, tuesday, wednesday] = checkoutCompletedTrend.days;
    const adminApi = await startBrowseAdminApi({
      [metricsNamed("checkout_completed")]: { status: 200, body: [checkoutCompleted] },
      [trendPath(checkoutCompleted.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: {
          ...checkoutCompletedTrend,
          days: [
            monday,
            { ...tuesday, capsReached: [{ sdkKeyKind: "client", reachedAt: "2026-12-08T18:40:12.000Z" }] },
            { ...wednesday, capsReached: [{ sdkKeyKind: "server", reachedAt: "2026-12-09T08:05:00.000Z" }] },
          ],
        },
      },
    });

    const { exitCode, stdout } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "checkout_completed",
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n").slice(7)).toEqual([
      "",
      "The daily cap of tracked events from client SDK keys was reached on 2026-12-08 at 18:40 UTC.",
      "The daily cap of tracked events from server SDK keys was reached on 2026-12-09 at 08:05 UTC.",
      "Events reported after a cap is reached are dropped until that day ends in UTC, and are not counted here.",
      "",
    ]);
  });

  it("says the trend is still being counted back, and prints no days, until the metric's count back is finished", async () => {
    const adminApi = await startBrowseAdminApi({
      [metricsNamed("checkout_completed")]: { status: 200, body: [checkoutCompleted] },
      [trendPath(checkoutCompleted.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: { ...checkoutCompletedTrend, firstDayCounted: "2026-12-09", countBackIsFinished: false },
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "checkout_completed",
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "checkout_completed in production, the last 3 days, in UTC days",
      "Counted up to 2026-12-09 09:30 UTC.",
      "",
      "This metric's trend is still being counted back over the tracked events of the 30 days before it was " +
        "created, usually within an hour.",
      "",
    ]);
  });

  it("says the environment received none of the metric's events in the days read when no day holds an event", async () => {
    const adminApi = await startBrowseAdminApi({
      [metricsNamed("checkout_completed")]: { status: 200, body: [checkoutCompleted] },
      [trendPath(checkoutCompleted.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: {
          ...checkoutCompletedTrend,
          days: daysWithoutEventsFrom("2026-12-07", 3).map((day) => ({ ...day, contextsSeen: 12 })),
        },
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "checkout_completed",
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "checkout_completed in production, the last 3 days, in UTC days",
      "Counted up to 2026-12-09 09:30 UTC.",
      "",
      "production received none of this metric's events in the last 3 days.",
      "",
    ]);
  });

  it("reads the last 30 UTC days up to today when --days is not given, naming the metric by --id", async () => {
    const adminApi = await startBrowseAdminApi({
      [`/metrics/${checkoutCompleted.id}`]: { status: 200, body: checkoutCompleted },
      [trendPath(checkoutCompleted.id, "firstDay=2026-11-10&lastDay=2026-12-09")]: {
        status: 200,
        body: {
          ...checkoutCompletedTrend,
          firstDay: "2026-11-10",
          days: [...daysWithoutEventsFrom("2026-11-10", 27), ...checkoutCompletedTrend.days],
        },
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      checkoutCompleted.id,
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")[0]).toEqual("checkout_completed in production, the last 30 days, in UTC days");
    expect(stdout.split("\n").slice(4, 5)).toEqual([
      "2026-11-10               0            -                   -                   -        0       0                        0",
    ]);
    expect(stdout.split("\n").length).toEqual(35);
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `GET ${projectPath(`/metrics/${checkoutCompleted.id}`)}`,
      `GET ${projectPath("/environments")}`,
      `GET ${projectPath(trendPath(checkoutCompleted.id, "firstDay=2026-11-10&lastDay=2026-12-09"))}`,
    ]);
  });
});

describe("metrics trend of a ratio", () => {
  it("prints one line per UTC day with the ratio, then the numerator's and the denominator's totals", async () => {
    const adminApi = await startBrowseAdminApi({
      [`/metrics/${revenuePerOrder.id}`]: { status: 200, body: revenuePerOrder },
      [trendPath(revenuePerOrder.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: revenuePerOrderTrend,
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      revenuePerOrder.id,
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "Ratio: order_completed value ÷ order_completed events in production, the last 3 days, in UTC days",
      "Counted up to 2026-12-09 09:30 UTC.",
      "",
      "DAY           RATIO   NUMERATOR   DENOMINATOR",
      "2026-12-07    83.50       250.5             3",
      "2026-12-08        -           0             0",
      "2026-12-09   150.00       1,200             8",
      "",
    ]);
  });

  it("says the environment received none of the ratio's events in the days read when no day holds a numerator or a denominator", async () => {
    const adminApi = await startBrowseAdminApi({
      [`/metrics/${revenuePerOrder.id}`]: { status: 200, body: revenuePerOrder },
      [trendPath(revenuePerOrder.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: {
          ...revenuePerOrderTrend,
          days: revenuePerOrderTrend.days.map((day) => ({ ...day, numeratorTotal: 0, denominatorTotal: 0 })),
        },
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      revenuePerOrder.id,
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "Ratio: order_completed value ÷ order_completed events in production, the last 3 days, in UTC days",
      "Counted up to 2026-12-09 09:30 UTC.",
      "",
      "production received none of this metric's events in the last 3 days.",
      "",
    ]);
  });
});

describe("metrics trend of a funnel", () => {
  it("reads the funnel with the time limit --funnel-time-limit-days gives, printing each day's share and contexts that started and finished, and from which day contexts can still finish", async () => {
    const adminApi = await startBrowseAdminApi({
      [`/metrics/${cartToPurchase.id}`]: { status: 200, body: cartToPurchase },
      [trendPath(cartToPurchase.id, "firstDay=2026-12-07&lastDay=2026-12-09&funnelTimeLimitDays=1")]: {
        status: 200,
        body: cartToPurchaseTrendWithinOneDay,
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      cartToPurchase.id,
      "--environment",
      "production",
      "--days",
      "3",
      "--funnel-time-limit-days",
      "1",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "Funnel: cart_viewed → checkout_started → checkout_completed in production, the last 3 days, in UTC days",
      "Counted up to 2026-12-09 09:30 UTC.",
      "",
      "DAY          FUNNEL   CONTEXTS THAT STARTED   CONTEXTS THAT FINISHED",
      "2026-12-07      40%                       5                        2",
      "2026-12-08      25%                       4                        1",
      "2026-12-09        -                       0                        0",
      "",
      "A context that started counts as finished when it reaches the last step within 1 day.",
      "Contexts that started on 2026-12-08 or later can still finish, so the share of those days can still rise.",
      "",
    ]);
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `GET ${projectPath(`/metrics/${cartToPurchase.id}`)}`,
      `GET ${projectPath("/environments")}`,
      `GET ${projectPath(trendPath(cartToPurchase.id, "firstDay=2026-12-07&lastDay=2026-12-09&funnelTimeLimitDays=1"))}`,
    ]);
  });

  it("says the environment received none of the funnel's events in the days read when no context started the funnel", async () => {
    const adminApi = await startBrowseAdminApi({
      [`/metrics/${cartToPurchase.id}`]: { status: 200, body: cartToPurchase },
      [trendPath(cartToPurchase.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: {
          ...cartToPurchaseTrendWithinOneDay,
          funnelTimeLimitDays: 7,
          days: cartToPurchaseTrendWithinOneDay.days.map((day) => ({
            ...day,
            contextsThatStarted: 0,
            contextsThatFinished: 0,
          })),
        },
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      cartToPurchase.id,
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "Funnel: cart_viewed → checkout_started → checkout_completed in production, the last 3 days, in UTC days",
      "Counted up to 2026-12-09 09:30 UTC.",
      "",
      "production received none of this metric's events in the last 3 days.",
      "",
    ]);
  });
});

describe("metrics trend of a retention metric", () => {
  it("prints each day's share only once its last day of retention has passed, with the contexts first seen and those that came back", async () => {
    const adminApi = await startBrowseAdminApi({
      [`/metrics/${nextDayReturns.id}`]: { status: 200, body: nextDayReturns },
      [trendPath(nextDayReturns.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: nextDayReturnsTrend,
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      nextDayReturns.id,
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "Retention: app_opened · day 1 in production, the last 3 days, in UTC days",
      "Counted up to 2026-12-09 09:30 UTC.",
      "",
      "DAY          RETENTION   CONTEXTS FIRST SEEN   CONTEXTS THAT CAME BACK",
      "2026-12-07         30%                    10                         3",
      "2026-12-08           -                     8                         2",
      "2026-12-09           -                     3                         0",
      "",
      "The share of the days from 2026-12-08 shows once their days of retention have passed and are counted.",
      "",
    ]);
  });

  it("says the environment received none of the retention metric's events in the days read when the environment first saw no context", async () => {
    const adminApi = await startBrowseAdminApi({
      [`/metrics/${nextDayReturns.id}`]: { status: 200, body: nextDayReturns },
      [trendPath(nextDayReturns.id, "firstDay=2026-12-07&lastDay=2026-12-09")]: {
        status: 200,
        body: {
          ...nextDayReturnsTrend,
          days: nextDayReturnsTrend.days.map((day) => ({
            ...day,
            contextsFirstSeen: 0,
            contextsThatCameBack: 0,
          })),
        },
      },
    });

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      nextDayReturns.id,
      "--environment",
      "production",
      "--days",
      "3",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "Retention: app_opened · day 1 in production, the last 3 days, in UTC days",
      "Counted up to 2026-12-09 09:30 UTC.",
      "",
      "production received none of this metric's events in the last 3 days.",
      "",
    ]);
  });
});

describe("metrics trend usage errors", () => {
  it("exits 2 without a request when --days is 0", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "checkout_completed",
      "--environment",
      "production",
      "--days",
      "0",
    ]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual("Error: --days takes a whole number from 1 to 397, not 0.\n");
    expect(adminApi.receivedRequests).toEqual([]);
  });

  it("exits 2 without a request when --days is more than 397", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "checkout_completed",
      "--environment",
      "production",
      "--days",
      "398",
    ]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual("Error: --days takes a whole number from 1 to 397, not 398.\n");
    expect(adminApi.receivedRequests).toEqual([]);
  });

  it("exits 2 without a request when --days is not a whole number", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "checkout_completed",
      "--environment",
      "production",
      "--days",
      "7.5",
    ]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual("Error: --days takes a whole number from 1 to 397, not 7.5.\n");
    expect(adminApi.receivedRequests).toEqual([]);
  });

  it("exits 2 without a request when --funnel-time-limit-days is 0", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      cartToPurchase.id,
      "--environment",
      "production",
      "--funnel-time-limit-days",
      "0",
    ]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual("Error: --funnel-time-limit-days takes a whole number from 1 to 30, not 0.\n");
    expect(adminApi.receivedRequests).toEqual([]);
  });

  it("exits 2 without a request when --funnel-time-limit-days is more than 30", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--id",
      cartToPurchase.id,
      "--environment",
      "production",
      "--funnel-time-limit-days",
      "31",
    ]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual("Error: --funnel-time-limit-days takes a whole number from 1 to 30, not 31.\n");
    expect(adminApi.receivedRequests).toEqual([]);
  });

  it("exits 2 without a request when neither an event name nor --id is given", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stdout, stderr } = await runMetricsCommand(adminApi.baseUrl, [
      "trend",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual("Error: Name the metric by its event name, or by its id with --id.\n");
    expect(adminApi.receivedRequests).toEqual([]);
  });
});
