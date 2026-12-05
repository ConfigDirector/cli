import { describe, expect, it } from "vitest";
import { adminApiUnderTest, firstEnvironmentOf } from "./support/admin-api-under-test.js";
import { jsonOf, startCliUnderTest } from "./support/built-cli.js";
import { createConversionMetric } from "./support/fixtures.js";

type CountsUnderTest = { buckets: { eventCount: number }[] };

describe.skipIf(adminApiUnderTest() === undefined)("tracked-events against the Admin API", () => {
  it("lists an environment's tracked events over the window it is given, with an SDK key kind the Admin API accepts", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);

    const listing = await cli.run(["tracked-events", "list", "--environment", environment.slug]);
    const totals = jsonOf(
      await cli.run([
        "tracked-events",
        "list",
        "--environment",
        environment.slug,
        "--window",
        "24h",
        "--sdk-key-kind",
        "server",
        "--json",
      ]),
    );

    expect(listing.exitCode).toEqual(0);
    expect(listing.stderr).toEqual("");
    expect(totals).toEqual(expect.objectContaining({ windowHours: 24, timezone: "UTC" }));
  });

  it("says a name no application sent had no events, and is read by the metric created for it", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const metric = await createConversionMetric(cli);

    const result = await cli.run([
      "tracked-events",
      "get",
      metric.eventName,
      "--environment",
      environment.slug,
    ]);

    expect(result.exitCode).toEqual(0);
    expect(result.stdout.split("\n")).toEqual([
      `${metric.eventName} in ${environment.slug}, last 7 days`,
      "No events",
      "Read by 1 metric",
      "",
      `By application and by SDK: no ${metric.eventName} events in the last 24 hours.`,
      "",
    ]);
  });

  it("counts no events on each day of the last 7 for a name no application sent, with the metric that reads it", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const metric = await createConversionMetric(cli);

    const counts = jsonOf(
      await cli.run(["tracked-events", "get", metric.eventName, "--environment", environment.slug, "--json"]),
    );

    expect(counts).toEqual(
      expect.objectContaining({
        name: metric.eventName,
        windowHours: 168,
        timezone: "UTC",
        eventCount: 0,
        eventsWithAContext: 0,
        lastReceivedAt: null,
        metricIds: [metric.id],
        breakdowns: {
          windowHours: 24,
          byApplication: { mostReceived: [], otherEventCount: 0 },
          bySdk: { mostReceived: [], otherEventCount: 0 },
        },
      }),
    );
    expect((counts as CountsUnderTest).buckets.map((bucket) => bucket.eventCount)).toEqual([
      0, 0, 0, 0, 0, 0, 0,
    ]);
  });
});
