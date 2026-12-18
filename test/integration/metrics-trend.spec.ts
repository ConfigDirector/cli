import { describe, expect, it } from "vitest";
import { adminApiUnderTest, firstEnvironmentOf } from "./support/admin-api-under-test.js";
import { jsonOf, startCliUnderTest, uniqueKey } from "./support/built-cli.js";
import { createConversionMetric, createMetricOfItsOwn } from "./support/fixtures.js";

type TrendUnderTest = { firstDay: string; lastDay: string };

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

const dayCountOf = (trend: unknown): number => {
  const { firstDay, lastDay } = trend as TrendUnderTest;
  return (Date.parse(lastDay) - Date.parse(firstDay)) / DAY_IN_MILLISECONDS + 1;
};

describe.skipIf(adminApiUnderTest() === undefined)("metrics trend against the Admin API", () => {
  it("reads a metric's trend in an environment over the last days --days gives", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const metric = await createConversionMetric(cli);

    const trend = jsonOf(
      await cli.run([
        "metrics",
        "trend",
        metric.eventName,
        "--environment",
        environment.slug,
        "--days",
        "7",
        "--json",
      ]),
    );

    expect(trend).toEqual(
      expect.objectContaining({
        definedBy: "event-name",
        metricId: metric.id,
        environmentId: environment.id,
      }),
    );
    expect(dayCountOf(trend)).toEqual(7);
  });

  it("names the metric and the environment on the first line of the trend it prints", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const metric = await createConversionMetric(cli);

    const result = await cli.run(["metrics", "trend", metric.eventName, "--environment", environment.slug]);

    expect(result.exitCode).toEqual(0);
    expect(result.stderr).toEqual("");
    expect(result.stdout.split("\n")[0]).toEqual(
      `${metric.eventName} in ${environment.slug}, the last 30 days, in UTC days`,
    );
  });

  it("reads a funnel's trend with the time limit --funnel-time-limit-days gives", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const metric = await createMetricOfItsOwn(cli, "funnel", {
      steps: [{ eventName: uniqueKey() }, { eventName: uniqueKey() }],
    });

    const trend = jsonOf(
      await cli.run([
        "metrics",
        "trend",
        "--id",
        metric.id,
        "--environment",
        environment.slug,
        "--funnel-time-limit-days",
        "3",
        "--json",
      ]),
    );

    expect(trend).toEqual(
      expect.objectContaining({ definedBy: "funnel", metricId: metric.id, funnelTimeLimitDays: 3 }),
    );
    expect(dayCountOf(trend)).toEqual(30);
  });

  it("exits 2 with ConfigDirector's refusal when --funnel-time-limit-days is given for a metric of one event name", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const metric = await createConversionMetric(cli);

    const result = await cli.run([
      "metrics",
      "trend",
      metric.eventName,
      "--environment",
      environment.slug,
      "--funnel-time-limit-days",
      "3",
    ]);

    expect(result.exitCode).toEqual(2);
    expect(result.stdout).toEqual("");
    expect(result.stderr).toContain(
      "funnelTimeLimitDays: Only a funnel's trend takes a funnelTimeLimitDays. Leave it out for this metric.",
    );
  });
});
