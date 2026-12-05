import { describe, expect, it } from "vitest";
import { run } from "../src/run.js";
import { projectPath, requestLinesOf, startBrowseAdminApi } from "./support/browse-admin-api.js";
import { productionEnvironment } from "./support/evaluate-admin-api.js";
import { createSandbox } from "./support/sandbox.js";

const runTrackedEventsCommand = async (baseUrl: string, commandLineArguments: string[]) => {
  const sandbox = await createSandbox();
  const invocation = sandbox.invocation({
    commandLineArguments: [
      "tracked-events",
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

const trackedEventsPath = (query: string) =>
  `/environments/${productionEnvironment.id}/tracked-events?${query}`;

const addToCartConversionId = "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f";

const checkoutConversionId = "2d3e4f5a-6b7c-4d8e-9f0a-1b2c3d4e5f6a";

const revenuePerCheckoutId = "3e4f5a6b-7c8d-4e9f-8a0b-2c3d4e5f6a7b";

const legacyCheckoutConversionId = "4f5a6b7c-8d9e-4f0a-9b1c-3d4e5f6a7b8c";

const signupConversionId = "5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d";

const pageView = {
  name: "page_view",
  eventCount: 210400,
  eventsWithAContext: 201880,
  lastReceivedAt: "2026-12-04T21:58:41.204Z",
  metricIds: [],
};

const legacyCheckout = {
  name: "legacy_checkout",
  eventCount: 84,
  eventsWithAContext: 61,
  lastReceivedAt: "2026-11-28T09:12:45.000Z",
  metricIds: [legacyCheckoutConversionId],
};

const productionTotals = {
  windowHours: 168,
  timezone: "UTC",
  names: [
    pageView,
    {
      name: "add_to_cart",
      eventCount: 58210,
      eventsWithAContext: 58210,
      lastReceivedAt: "2026-12-04T21:58:12.530Z",
      metricIds: [addToCartConversionId],
    },
    {
      name: "checkout_completed",
      eventCount: 12480,
      eventsWithAContext: 12301,
      lastReceivedAt: "2026-12-04T21:55:02.118Z",
      metricIds: [checkoutConversionId, revenuePerCheckoutId],
    },
    {
      name: "signup_completed",
      eventCount: 2310,
      eventsWithAContext: 2310,
      lastReceivedAt: "2026-12-04T21:47:30.000Z",
      metricIds: [],
    },
    legacyCheckout,
  ],
  otherNamesEventCount: 0,
  cappedDays: [
    {
      dayStart: "2026-12-02T00:00:00.000Z",
      capsReached: [{ sdkKeyKind: "client", reachedAt: "2026-12-02T18:40:12.000Z" }],
    },
  ],
};

const countsPath = (query: string) =>
  `/environments/${productionEnvironment.id}/tracked-events/counts?${query}`;

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

const DAY_IN_MILLISECONDS = 24 * HOUR_IN_MILLISECONDS;

const sameCountBuckets = (series: {
  firstStart: string;
  millisecondsApart: number;
  count: number;
  eventCountEach: number;
}) =>
  Array.from({ length: series.count }, (_, index) => ({
    start: new Date(Date.parse(series.firstStart) + index * series.millisecondsApart).toISOString(),
    eventCount: series.eventCountEach,
  }));

const checkoutCompletedCounts = {
  name: "checkout_completed",
  windowHours: 168,
  timezone: "UTC",
  eventCount: 12480,
  eventsWithAContext: 12301,
  lastReceivedAt: "2026-12-04T21:55:02.118Z",
  buckets: [
    { start: "2026-11-28T00:00:00.000Z", eventCount: 1702 },
    { start: "2026-11-29T00:00:00.000Z", eventCount: 1815 },
    { start: "2026-11-30T00:00:00.000Z", eventCount: 1640 },
    { start: "2026-12-01T00:00:00.000Z", eventCount: 2210 },
    { start: "2026-12-02T00:00:00.000Z", eventCount: 2034 },
    { start: "2026-12-03T00:00:00.000Z", eventCount: 1568 },
    { start: "2026-12-04T00:00:00.000Z", eventCount: 1511 },
  ],
  metricIds: [checkoutConversionId, revenuePerCheckoutId],
  otherNamesEventCount: 0,
  breakdowns: {
    windowHours: 24,
    byApplication: {
      mostReceived: [
        { appName: "storefront-web", appVersion: "4.2.1", eventCount: 1320 },
        { appName: "ios-app", appVersion: "7.0.3", eventCount: 341 },
        { appName: "android-app", appVersion: "3.9.0", eventCount: 162 },
      ],
      otherEventCount: 0,
    },
    bySdk: {
      mostReceived: [
        { sdkName: "js-client", sdkVersion: "1.12.0", eventCount: 1320 },
        { sdkName: "swift", sdkVersion: "1.12.0", eventCount: 341 },
        { sdkName: "android", sdkVersion: "1.11.0", eventCount: 162 },
      ],
      otherEventCount: 0,
    },
  },
};

const noRecentEvents = {
  windowHours: 24,
  byApplication: { mostReceived: [], otherEventCount: 0 },
  bySdk: { mostReceived: [], otherEventCount: 0 },
};

const signupStartedCounts = {
  name: "signup_started",
  windowHours: 168,
  timezone: "UTC",
  eventCount: 0,
  eventsWithAContext: 0,
  lastReceivedAt: null,
  buckets: [
    { start: "2026-11-28T00:00:00.000Z", eventCount: 0 },
    { start: "2026-11-29T00:00:00.000Z", eventCount: 0 },
    { start: "2026-11-30T00:00:00.000Z", eventCount: 0 },
    { start: "2026-12-01T00:00:00.000Z", eventCount: 0 },
    { start: "2026-12-02T00:00:00.000Z", eventCount: 0 },
    { start: "2026-12-03T00:00:00.000Z", eventCount: 0 },
    { start: "2026-12-04T00:00:00.000Z", eventCount: 0 },
  ],
  metricIds: [],
  otherNamesEventCount: 0,
  breakdowns: noRecentEvents,
};

const legacyCheckoutCounts = {
  name: "legacy_checkout",
  windowHours: 168,
  timezone: "UTC",
  eventCount: 84,
  eventsWithAContext: 61,
  lastReceivedAt: "2026-11-28T09:12:45.000Z",
  buckets: [
    { start: "2026-11-28T00:00:00.000Z", eventCount: 84 },
    { start: "2026-11-29T00:00:00.000Z", eventCount: 0 },
    { start: "2026-11-30T00:00:00.000Z", eventCount: 0 },
    { start: "2026-12-01T00:00:00.000Z", eventCount: 0 },
    { start: "2026-12-02T00:00:00.000Z", eventCount: 0 },
    { start: "2026-12-03T00:00:00.000Z", eventCount: 0 },
    { start: "2026-12-04T00:00:00.000Z", eventCount: 0 },
  ],
  metricIds: [legacyCheckoutConversionId],
  otherNamesEventCount: 0,
  breakdowns: noRecentEvents,
};

const noTrackedEvents = {
  windowHours: 168,
  timezone: "UTC",
  names: [],
  otherNamesEventCount: 0,
  cappedDays: [],
};

describe("tracked-events list", () => {
  it("prints a header row, then one line per event name with its counts, when it was last received and how many metrics read it, then the daily caps reached", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: productionTotals,
      },
    });

    const { exitCode, stdout, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "NAME                  EVENTS   WITH A CONTEXT   LAST RECEIVED          METRICS",
      "page_view            210,400          201,880   2026-12-04 21:58 UTC",
      "add_to_cart           58,210           58,210   2026-12-04 21:58 UTC   1",
      "checkout_completed    12,480           12,301   2026-12-04 21:55 UTC   2",
      "signup_completed       2,310            2,310   2026-12-04 21:47 UTC",
      "legacy_checkout           84               61   2026-11-28 09:12 UTC   1",
      "",
      "The daily cap of tracked events from client SDK keys was reached on 2026-12-02 at 18:40 UTC.",
      "Events reported after a cap is reached are dropped until that day ends in UTC, and are not counted here.",
      "",
    ]);
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `GET ${projectPath("/environments")}`,
      `GET ${projectPath(trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both"))}`,
    ]);
  });

  it("says how many events the other names, less received, add up to after the list", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: { ...noTrackedEvents, names: [pageView], otherNamesEventCount: 1204 },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")).toEqual([
      "NAME         EVENTS   WITH A CONTEXT   LAST RECEIVED          METRICS",
      "page_view   210,400          201,880   2026-12-04 21:58 UTC",
      "",
      "Other names, less received, are counted together: 1,204 events.",
      "",
    ]);
  });

  it("says only how many events the other names add up to when every name received in the window is less received", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=8&timezone=UTC&sdkKeyKind=server")]: {
        status: 200,
        body: { ...noTrackedEvents, windowHours: 8, otherNamesEventCount: 1204 },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--window",
      "8h",
      "--sdk-key-kind",
      "server",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")).toEqual([
      "Other names, less received, are counted together: 1,204 events.",
      "",
    ]);
  });

  it("writes the events of the other names in the singular when there is one", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: { ...noTrackedEvents, names: [pageView], otherNamesEventCount: 1 },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
    ]);

    expect(stdout.split("\n")[3]).toEqual("Other names, less received, are counted together: 1 event.");
  });

  it("names each daily cap reached in the window by its SDK key kind and when it was reached", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...noTrackedEvents,
          names: [pageView],
          cappedDays: [
            {
              dayStart: "2026-12-01T00:00:00.000Z",
              capsReached: [{ sdkKeyKind: "server", reachedAt: "2026-12-01T23:05:00.000Z" }],
            },
            {
              dayStart: "2026-12-02T00:00:00.000Z",
              capsReached: [
                { sdkKeyKind: "client", reachedAt: "2026-12-02T18:40:12.000Z" },
                { sdkKeyKind: "server", reachedAt: "2026-12-02T20:15:59.000Z" },
              ],
            },
          ],
        },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n").slice(2)).toEqual([
      "",
      "The daily cap of tracked events from server SDK keys was reached on 2026-12-01 at 23:05 UTC.",
      "The daily cap of tracked events from client SDK keys was reached on 2026-12-02 at 18:40 UTC.",
      "The daily cap of tracked events from server SDK keys was reached on 2026-12-02 at 20:15 UTC.",
      "Events reported after a cap is reached are dropped until that day ends in UTC, and are not counted here.",
      "",
    ]);
  });

  it("says how many events the other names add up to before the daily caps reached", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: { ...productionTotals, otherNamesEventCount: 1204 },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
    ]);

    expect(stdout.split("\n").slice(6)).toEqual([
      "",
      "Other names, less received, are counted together: 1,204 events.",
      "The daily cap of tracked events from client SDK keys was reached on 2026-12-02 at 18:40 UTC.",
      "Events reported after a cap is reached are dropped until that day ends in UTC, and are not counted here.",
      "",
    ]);
  });

  it("says the environment has received no tracked events in the window when the list is empty", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: noTrackedEvents,
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")).toEqual(["production has received no tracked events in the last 7 days.", ""]);
  });

  it("prints the event name lines without the header row with --no-headers", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: { ...noTrackedEvents, names: [pageView, legacyCheckout] },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--no-headers",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")).toEqual([
      "page_view         210,400   201,880   2026-12-04 21:58 UTC",
      "legacy_checkout        84        61   2026-11-28 09:12 UTC   1",
      "",
    ]);
  });

  it("prints the API's response as received and nothing else with --json", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: productionTotals,
      },
    });

    const { exitCode, stdout, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--json",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(JSON.parse(stdout)).toEqual(productionTotals);
  });

  it("names the SDK key kind and the window it was given when the list is empty", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=24&timezone=UTC&sdkKeyKind=client")]: {
        status: 200,
        body: { ...noTrackedEvents, windowHours: 24 },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--window",
      "24h",
      "--sdk-key-kind",
      "client",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")).toEqual([
      "production has received no tracked events from client SDK keys in the last 24 hours.",
      "",
    ]);
  });

  it("names server SDK keys and the last 48 hours when the list of those is empty", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=48&timezone=UTC&sdkKeyKind=server")]: {
        status: 200,
        body: { ...noTrackedEvents, windowHours: 48 },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--window",
      "48h",
      "--sdk-key-kind",
      "server",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")).toEqual([
      "production has received no tracked events from server SDK keys in the last 48 hours.",
      "",
    ]);
  });

  it("says no tracked events were received with --no-headers when the list is empty", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: noTrackedEvents,
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--no-headers",
    ]);

    expect(stdout.split("\n")).toEqual(["production has received no tracked events in the last 7 days.", ""]);
  });

  it("says when the daily cap was reached even when no event was received in the window", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=8&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...noTrackedEvents,
          windowHours: 8,
          cappedDays: [
            {
              dayStart: "2026-12-04T00:00:00.000Z",
              capsReached: [{ sdkKeyKind: "client", reachedAt: "2026-12-04T09:30:00.000Z" }],
            },
          ],
        },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--window",
      "8h",
    ]);

    expect(stdout.split("\n")).toEqual([
      "production has received no tracked events in the last 8 hours.",
      "",
      "The daily cap of tracked events from client SDK keys was reached on 2026-12-04 at 09:30 UTC.",
      "Events reported after a cap is reached are dropped until that day ends in UTC, and are not counted here.",
      "",
    ]);
  });

  it("counts the last 30 days with --window 30d", async () => {
    const adminApi = await startBrowseAdminApi({
      [trackedEventsPath("windowHours=720&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: { ...noTrackedEvents, windowHours: 720 },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--window",
      "30d",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")).toEqual([
      "production has received no tracked events in the last 30 days.",
      "",
    ]);
  });

  it("exits 2 listing the project's environments when no environment has the slug", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stdout, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "staging",
    ]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual(
      'Error: No environment in web-app has the slug "staging". Its environments are test, production.\n',
    );
  });
});

describe("tracked-events get", () => {
  it("prints the name's counts in the window, the metrics that read it, its count per day and its last 24 hours by application and by SDK", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: checkoutCompletedCounts,
      },
    });

    const { exitCode, stdout, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "checkout_completed in production, last 7 days",
      "12,480 events, 12,301 with a context, last received 2026-12-04 21:55 UTC",
      "Read by 2 metrics",
      "",
      "DAY          EVENTS",
      "2026-11-28    1,702",
      "2026-11-29    1,815",
      "2026-11-30    1,640",
      "2026-12-01    2,210",
      "2026-12-02    2,034",
      "2026-12-03    1,568",
      "2026-12-04    1,511",
      "",
      "By application, last 24 hours",
      "storefront-web 4.2.1   1,320",
      "ios-app 7.0.3            341",
      "android-app 3.9.0        162",
      "",
      "By SDK, last 24 hours",
      "js-client 1.12.0   1,320",
      "swift 1.12.0         341",
      "android 1.11.0       162",
      "",
    ]);
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `GET ${projectPath("/environments")}`,
      `GET ${projectPath(countsPath("name=checkout_completed&windowHours=168&timezone=UTC&sdkKeyKind=both"))}`,
    ]);
  });

  it("prints the name's count per hour in UTC with --window 8h", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=8&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...checkoutCompletedCounts,
          windowHours: 8,
          eventCount: 1511,
          eventsWithAContext: 1509,
          lastReceivedAt: "2026-12-04T21:15:48.000Z",
          buckets: [
            { start: "2026-12-04T14:00:00.000Z", eventCount: 168 },
            { start: "2026-12-04T15:00:00.000Z", eventCount: 201 },
            { start: "2026-12-04T16:00:00.000Z", eventCount: 187 },
            { start: "2026-12-04T17:00:00.000Z", eventCount: 199 },
            { start: "2026-12-04T18:00:00.000Z", eventCount: 214 },
            { start: "2026-12-04T19:00:00.000Z", eventCount: 176 },
            { start: "2026-12-04T20:00:00.000Z", eventCount: 190 },
            { start: "2026-12-04T21:00:00.000Z", eventCount: 176 },
          ],
        },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
      "--window",
      "8h",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n").slice(0, 14)).toEqual([
      "checkout_completed in production, last 8 hours",
      "1,511 events, 1,509 with a context, last received 2026-12-04 21:15 UTC",
      "Read by 2 metrics",
      "",
      "HOUR                   EVENTS",
      "2026-12-04 14:00 UTC      168",
      "2026-12-04 15:00 UTC      201",
      "2026-12-04 16:00 UTC      187",
      "2026-12-04 17:00 UTC      199",
      "2026-12-04 18:00 UTC      214",
      "2026-12-04 19:00 UTC      176",
      "2026-12-04 20:00 UTC      190",
      "2026-12-04 21:00 UTC      176",
      "",
    ]);
  });

  it("prints the name's count per hour with --window 24h", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=24&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...checkoutCompletedCounts,
          windowHours: 24,
          eventCount: 1512,
          eventsWithAContext: 1510,
          buckets: sameCountBuckets({
            firstStart: "2026-12-03T22:00:00.000Z",
            millisecondsApart: HOUR_IN_MILLISECONDS,
            count: 24,
            eventCountEach: 63,
          }),
        },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
      "--window",
      "24h",
    ]);

    const lines = stdout.split("\n");
    expect([lines[0], lines[4], lines[5], lines[28], lines[29]]).toEqual([
      "checkout_completed in production, last 24 hours",
      "HOUR                   EVENTS",
      "2026-12-03 22:00 UTC       63",
      "2026-12-04 21:00 UTC       63",
      "",
    ]);
  });

  it("prints the name's count per hour with --window 48h", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=48&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...checkoutCompletedCounts,
          windowHours: 48,
          eventCount: 3024,
          eventsWithAContext: 3020,
          buckets: sameCountBuckets({
            firstStart: "2026-12-02T22:00:00.000Z",
            millisecondsApart: HOUR_IN_MILLISECONDS,
            count: 48,
            eventCountEach: 63,
          }),
        },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
      "--window",
      "48h",
    ]);

    const lines = stdout.split("\n");
    expect([lines[0], lines[4], lines[5], lines[52], lines[53]]).toEqual([
      "checkout_completed in production, last 48 hours",
      "HOUR                   EVENTS",
      "2026-12-02 22:00 UTC       63",
      "2026-12-04 21:00 UTC       63",
      "",
    ]);
  });

  it("prints the name's count per day with --window 30d", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=720&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...checkoutCompletedCounts,
          windowHours: 720,
          eventCount: 54000,
          eventsWithAContext: 53900,
          buckets: sameCountBuckets({
            firstStart: "2026-11-05T00:00:00.000Z",
            millisecondsApart: DAY_IN_MILLISECONDS,
            count: 30,
            eventCountEach: 1800,
          }),
        },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
      "--window",
      "30d",
    ]);

    const lines = stdout.split("\n");
    expect([lines[0], lines[4], lines[5], lines[34], lines[35]]).toEqual([
      "checkout_completed in production, last 30 days",
      "DAY          EVENTS",
      "2026-11-05    1,800",
      "2026-12-04    1,800",
      "",
    ]);
  });

  it("says a name had no events in the window, with no count per day, and none by application or SDK", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=signup_started&windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: signupStartedCounts,
      },
    });

    const { exitCode, stdout, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "signup_started",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "signup_started in production, last 7 days",
      "No events",
      "Read by no metric",
      "",
      "By application and by SDK: no signup_started events in the last 24 hours.",
      "",
    ]);
  });

  it("says the other names, less received, may include a name with no events of its own", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=signup_started&windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: { ...signupStartedCounts, metricIds: [signupConversionId], otherNamesEventCount: 40 },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "signup_started",
      "--environment",
      "production",
    ]);

    expect(stdout.split("\n").slice(0, 4)).toEqual([
      "signup_started in production, last 7 days",
      "No events",
      "Other names, less received, are counted together: 40 events. signup_started may be among them.",
      "Read by 1 metric",
    ]);
  });

  it("says a name received in the window had no events in the last 24 hours to count by application or SDK", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=legacy_checkout&windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: legacyCheckoutCounts,
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "legacy_checkout",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")).toEqual([
      "legacy_checkout in production, last 7 days",
      "84 events, 61 with a context, last received 2026-11-28 09:12 UTC",
      "Read by 1 metric",
      "",
      "DAY          EVENTS",
      "2026-11-28       84",
      "2026-11-29        0",
      "2026-11-30        0",
      "2026-12-01        0",
      "2026-12-02        0",
      "2026-12-03        0",
      "2026-12-04        0",
      "",
      "By application and by SDK: no legacy_checkout events in the last 24 hours.",
      "",
    ]);
  });

  it("shows the last 24 hours by application and by SDK when the window of 8 hours holds no event of the name", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=8&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...checkoutCompletedCounts,
          windowHours: 8,
          eventCount: 0,
          eventsWithAContext: 0,
          lastReceivedAt: null,
          buckets: [
            { start: "2026-12-04T14:00:00.000Z", eventCount: 0 },
            { start: "2026-12-04T15:00:00.000Z", eventCount: 0 },
            { start: "2026-12-04T16:00:00.000Z", eventCount: 0 },
            { start: "2026-12-04T17:00:00.000Z", eventCount: 0 },
            { start: "2026-12-04T18:00:00.000Z", eventCount: 0 },
            { start: "2026-12-04T19:00:00.000Z", eventCount: 0 },
            { start: "2026-12-04T20:00:00.000Z", eventCount: 0 },
            { start: "2026-12-04T21:00:00.000Z", eventCount: 0 },
          ],
        },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
      "--window",
      "8h",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")).toEqual([
      "checkout_completed in production, last 8 hours",
      "No events",
      "Read by 2 metrics",
      "",
      "By application, last 24 hours",
      "storefront-web 4.2.1   1,320",
      "ios-app 7.0.3            341",
      "android-app 3.9.0        162",
      "",
      "By SDK, last 24 hours",
      "js-client 1.12.0   1,320",
      "swift 1.12.0         341",
      "android 1.11.0       162",
      "",
    ]);
  });

  it("shows an application or SDK without a name as Unknown, and one without a version by its name alone", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...checkoutCompletedCounts,
          breakdowns: {
            windowHours: 24,
            byApplication: {
              mostReceived: [
                { appName: "storefront-web", appVersion: null, eventCount: 1320 },
                { appName: null, appVersion: null, eventCount: 503 },
              ],
              otherEventCount: 0,
            },
            bySdk: {
              mostReceived: [
                { sdkName: "js-client", sdkVersion: null, eventCount: 1320 },
                { sdkName: null, sdkVersion: "1.12.0", eventCount: 503 },
              ],
              otherEventCount: 0,
            },
          },
        },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
    ]);

    expect(stdout.split("\n").slice(13)).toEqual([
      "By application, last 24 hours",
      "storefront-web   1,320",
      "Unknown            503",
      "",
      "By SDK, last 24 hours",
      "js-client   1,320",
      "Unknown       503",
      "",
    ]);
  });

  it("adds up the events beyond the most received applications and SDKs as Other versions", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...checkoutCompletedCounts,
          breakdowns: {
            ...checkoutCompletedCounts.breakdowns,
            byApplication: { ...checkoutCompletedCounts.breakdowns.byApplication, otherEventCount: 25 },
            bySdk: { ...checkoutCompletedCounts.breakdowns.bySdk, otherEventCount: 7 },
          },
        },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
    ]);

    expect(stdout.split("\n").slice(13)).toEqual([
      "By application, last 24 hours",
      "storefront-web 4.2.1   1,320",
      "ios-app 7.0.3            341",
      "android-app 3.9.0        162",
      "Other versions            25",
      "",
      "By SDK, last 24 hours",
      "js-client 1.12.0   1,320",
      "swift 1.12.0         341",
      "android 1.11.0       162",
      "Other versions         7",
      "",
    ]);
  });

  it("writes one event, and one metric, in the singular", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: {
          ...checkoutCompletedCounts,
          eventCount: 1,
          eventsWithAContext: 1,
          metricIds: [checkoutConversionId],
        },
      },
    });

    const { stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
    ]);

    expect(stdout.split("\n").slice(1, 3)).toEqual([
      "1 event, 1 with a context, last received 2026-12-04 21:55 UTC",
      "Read by 1 metric",
    ]);
  });

  it("names client SDK keys on the first line with --sdk-key-kind client", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=168&timezone=UTC&sdkKeyKind=client")]: {
        status: 200,
        body: checkoutCompletedCounts,
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
      "--sdk-key-kind",
      "client",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")[0]).toEqual(
      "checkout_completed in production, last 7 days, from client SDK keys",
    );
  });

  it("names server SDK keys on the first line with --sdk-key-kind server", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=168&timezone=UTC&sdkKeyKind=server")]: {
        status: 200,
        body: checkoutCompletedCounts,
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
      "--sdk-key-kind",
      "server",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")[0]).toEqual(
      "checkout_completed in production, last 7 days, from server SDK keys",
    );
  });

  it("finds a name holding spaces and an ampersand", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=Order+Paid+%26+Shipped&windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: { ...checkoutCompletedCounts, name: "Order Paid & Shipped" },
      },
    });

    const { exitCode, stdout } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "Order Paid & Shipped",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(0);
    expect(stdout.split("\n")[0]).toEqual("Order Paid & Shipped in production, last 7 days");
  });

  it("prints the API's response as received and nothing else with --json", async () => {
    const adminApi = await startBrowseAdminApi({
      [countsPath("name=checkout_completed&windowHours=168&timezone=UTC&sdkKeyKind=both")]: {
        status: 200,
        body: checkoutCompletedCounts,
      },
    });

    const { exitCode, stdout, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
      "--environment",
      "production",
      "--json",
    ]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(JSON.parse(stdout)).toEqual(checkoutCompletedCounts);
  });

  it("exits 2 listing the API's errors when the API refuses the name", async () => {
    const tooLongName = "e".repeat(151);
    const adminApi = await startBrowseAdminApi({
      [countsPath(`name=${tooLongName}&windowHours=168&timezone=UTC&sdkKeyKind=both`)]: {
        status: 400,
        body: { errors: [{ name: "name", message: "An event name has 1 to 150 characters" }] },
      },
    });

    const { exitCode, stdout, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      tooLongName,
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual(
      "Error: The Admin API rejected the request:\n  name: An event name has 1 to 150 characters\n",
    );
  });
});

describe("tracked-events get usage errors", () => {
  it("exits 2 before any request when the event name is left out", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "--environment",
      "production",
    ]);

    expect(exitCode).toEqual(2);
    expect(stderr).toContain("missing required argument 'event name'");
    expect(requestLinesOf(adminApi)).toEqual([]);
  });

  it("exits 2 before any request when --environment is left out", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "get",
      "checkout_completed",
    ]);

    expect(exitCode).toEqual(2);
    expect(stderr).toContain("--environment");
    expect(requestLinesOf(adminApi)).toEqual([]);
  });
});

describe("tracked-events list usage errors", () => {
  it("exits 2 before any request when --environment is left out", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, ["list"]);

    expect(exitCode).toEqual(2);
    expect(stderr).toContain("--environment");
    expect(requestLinesOf(adminApi)).toEqual([]);
  });

  it("exits 2 before any request naming the windows it takes when --window names another", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--window",
      "72h",
    ]);

    expect(exitCode).toEqual(2);
    expect(stderr).toContain("8h, 24h, 48h, 7d, 30d");
    expect(requestLinesOf(adminApi)).toEqual([]);
  });

  it("exits 2 before any request naming the SDK key kinds it takes when --sdk-key-kind names another", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stderr } = await runTrackedEventsCommand(adminApi.baseUrl, [
      "list",
      "--environment",
      "production",
      "--sdk-key-kind",
      "mobile",
    ]);

    expect(exitCode).toEqual(2);
    expect(stderr).toContain("client, server, both");
    expect(requestLinesOf(adminApi)).toEqual([]);
  });
});
