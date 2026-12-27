import { describe, expect, it } from "vitest";
import { adminApiUnderTest, environmentsOf, firstEnvironmentOf } from "./support/admin-api-under-test.js";
import { jsonOf, startCliUnderTest, uniqueKey } from "./support/built-cli.js";
import {
  configKeyRemovedWhenTestFinishes,
  createBooleanFlag,
  createExperiment,
  createPrerequisiteAndDependentConfig,
  setProPlanRule,
} from "./support/fixtures.js";

type ListedConfig = { key: string; type: string; state: string };

type ConfigWithTargets = {
  key: string;
  type: string;
  role: string;
  lifetime: string;
  targets: { environment: { slug: string }; rules: unknown[]; defaultValue: string }[];
};

const listedKeys = (configs: unknown): string[] => (configs as ListedConfig[]).map((config) => config.key);

describe.skipIf(adminApiUnderTest() === undefined)("configs against the Admin API", () => {
  it("creates a boolean flag the project then lists as new", async () => {
    const cli = await startCliUnderTest();

    const key = await createBooleanFlag(cli);

    const listed = jsonOf(await cli.run(["configs", "list", "--json"])) as ListedConfig[];

    expect(listed.find((config) => config.key === key)).toEqual(
      expect.objectContaining({ key, type: "boolean", state: "new" }),
    );
  });

  it("creates a kill switch without --lifetime that ConfigDirector stores as permanent", async () => {
    const cli = await startCliUnderTest();
    const key = configKeyRemovedWhenTestFinishes(cli);

    const result = await cli.run([
      "configs",
      "create",
      "--key",
      key,
      "--type",
      "boolean",
      "--role",
      "kill-switch",
      "--default-value",
      "true",
    ]);

    expect(result.exitCode).toEqual(0);
    expect(jsonOf(await cli.run(["configs", "get", key, "--json"]))).toEqual(
      expect.objectContaining({ key, role: "kill-switch", lifetime: "permanent" }),
    );
  });

  it("exits 1 naming the existing config when the key is already taken", async () => {
    const cli = await startCliUnderTest();
    const key = await createBooleanFlag(cli);

    const result = await cli.run([
      "configs",
      "create",
      "--key",
      key,
      "--type",
      "string",
      "--role",
      "config",
      "--lifetime",
      "permanent",
      "--default-value",
      "blue",
      "--json",
    ]);

    expect(result.exitCode).toEqual(1);
    expect(JSON.parse(result.stdout)).toEqual(
      expect.objectContaining({ key, type: "boolean", role: "flag" }),
    );
  });

  it("copies a config within the project with its targeting rules", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const key = await createBooleanFlag(cli);
    await setProPlanRule(cli, key, environment.slug);
    const copyKey = configKeyRemovedWhenTestFinishes(cli);

    const result = await cli.run(["configs", "copy", key, "--key", copyKey]);

    expect(result.exitCode).toEqual(0);
    expect(result.stdout.split("\n")[0]).toEqual(
      `Copied ${key} in ${cli.project.slug} to ${copyKey} in ${cli.project.slug}.`,
    );
    const copy = jsonOf(await cli.run(["configs", "get", copyKey, "--json"])) as ConfigWithTargets;
    expect(copy).toEqual(expect.objectContaining({ key: copyKey, type: "boolean", role: "flag" }));
    expect(copy.targets.find((target) => target.environment.slug === environment.slug)?.rules).toEqual([
      expect.objectContaining({ type: "conditional", value: true }),
    ]);
  });

  it("prints the plan of a copy without creating the config with --dry-run", async () => {
    const cli = await startCliUnderTest();
    const environments = await environmentsOf(cli.adminApi, cli.project);
    const key = await createBooleanFlag(cli);
    const copyKey = configKeyRemovedWhenTestFinishes(cli);

    const result = await cli.run(["configs", "copy", key, "--key", copyKey, "--dry-run", "--json"]);

    expect(result.exitCode).toEqual(0);
    expect(JSON.parse(result.stdout)).toEqual({
      plan: expect.objectContaining({
        environments: expect.arrayContaining(
          environments.map((environment) =>
            expect.objectContaining({ slug: environment.slug, sourceSlug: environment.slug, rulesCopied: 0 }),
          ),
        ),
        skippedSourceEnvironments: [],
      }),
    });
    expect((await cli.run(["configs", "get", copyKey])).exitCode).toEqual(2);
  });

  it("lists only the configs in the requested lifecycle state", async () => {
    const cli = await startCliUnderTest();
    const key = await createBooleanFlag(cli);

    const newConfigs = jsonOf(await cli.run(["configs", "list", "--state", "new", "--json"]));
    const staleConfigs = jsonOf(await cli.run(["configs", "list", "--state", "stale", "--json"]));

    expect(listedKeys(newConfigs)).toContain(key);
    expect(listedKeys(staleConfigs)).not.toContain(key);
  });

  it("shows a config's settings and its default targeting rule value in every environment", async () => {
    const cli = await startCliUnderTest();
    const environments = await environmentsOf(cli.adminApi, cli.project);
    const key = await createBooleanFlag(cli);

    const config = jsonOf(await cli.run(["configs", "get", key, "--json"])) as ConfigWithTargets;

    expect(config).toEqual(
      expect.objectContaining({ key, type: "boolean", role: "flag", lifetime: "temporary" }),
    );
    expect(config.targets).toHaveLength(environments.length);
    expect(config.targets).toEqual(
      expect.arrayContaining(
        environments.map((environment) =>
          expect.objectContaining({
            environment: expect.objectContaining({ slug: environment.slug }),
            rules: [],
            defaultValue: "false",
          }),
        ),
      ),
    );
  });

  it("shows a config's prerequisite and not-met value, and the prerequisite config's dependent config", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const { prerequisiteConfig, dependentConfigKey } = await createPrerequisiteAndDependentConfig(
      cli,
      environment.slug,
    );

    const dependent = await cli.run(["configs", "get", dependentConfigKey]);
    const prerequisite = await cli.run(["configs", "get", prerequisiteConfig.key]);

    expect(dependent.exitCode).toEqual(0);
    expect(dependent.stdout).toContain(
      [
        `  Prerequisite: ${prerequisiteConfig.key} (${prerequisiteConfig.id}) is one of true`,
        "  Not-met value: false",
        "  1. plan is one of pro: true",
        "  Default targeting rule: false",
        "",
      ].join("\n"),
    );
    expect(prerequisite.exitCode).toEqual(0);
    expect(prerequisite.stdout).toContain(
      `  Prerequisite of 1 config:\n    ${dependentConfigKey} in ${environment.slug}\n`,
    );
  });

  it("names the variation an experiment's default targeting rule value is", async () => {
    const cli = await startCliUnderTest();
    const key = await createExperiment(cli);

    const shown = await cli.run(["configs", "get", key]);

    expect(shown.exitCode).toEqual(0);
    expect(shown.stdout.split("\n")).toContain("  Default targeting rule: control (Start free trial)");
  });

  it("exits 2 saying no config has the key when configs get names a missing config", async () => {
    const cli = await startCliUnderTest();
    const key = uniqueKey();

    const result = await cli.run(["configs", "get", key]);

    expect(result.exitCode).toEqual(2);
    expect(result.stdout).toEqual("");
    expect(result.stderr).toEqual(`Error: No config in ${cli.project.slug} has the key "${key}".\n`);
  });

  it("shows no SDK evaluations for a config no SDK has evaluated", async () => {
    const cli = await startCliUnderTest();
    const key = await createBooleanFlag(cli);

    const activity = jsonOf(await cli.run(["configs", "activity", key, "--json"]));

    expect(activity).toEqual(expect.objectContaining({ latestEvaluations: [] }));
  });

  it("exits 2 saying no config has the key when configs activity names a missing config", async () => {
    const cli = await startCliUnderTest();
    const key = uniqueKey();

    const result = await cli.run(["configs", "activity", key]);

    expect(result.exitCode).toEqual(2);
    expect(result.stdout).toEqual("");
    expect(result.stderr).toEqual(`Error: No config in ${cli.project.slug} has the key "${key}".\n`);
  });

  it("archives a config so the project no longer lists it", async () => {
    const cli = await startCliUnderTest();
    const key = await createBooleanFlag(cli);

    const result = await cli.run(["configs", "archive", key, "--json"]);

    expect(result.exitCode).toEqual(0);
    expect(JSON.parse(result.stdout)).toEqual({ archivedConfigKey: key });
    expect(listedKeys(jsonOf(await cli.run(["configs", "list", "--json"])))).not.toContain(key);
  });

  it("exits 2 naming the dependent config and its environment, and archives nothing, when the config is a prerequisite", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const { prerequisiteConfig, dependentConfigKey } = await createPrerequisiteAndDependentConfig(
      cli,
      environment.slug,
    );

    const result = await cli.run(["configs", "archive", prerequisiteConfig.key]);

    expect(result.exitCode).toEqual(2);
    expect(result.stdout).toEqual("");
    expect(result.stderr.split("\n").slice(0, 2)).toEqual([
      `Error: The config ${prerequisiteConfig.key} is a prerequisite of 1 config, so it was not archived:`,
      `  ${dependentConfigKey} in ${environment.slug}`,
    ]);
    expect(listedKeys(jsonOf(await cli.run(["configs", "list", "--json"])))).toContain(
      prerequisiteConfig.key,
    );
  });

  it("exits 2 saying no config has the key when configs archive names a missing config", async () => {
    const cli = await startCliUnderTest();
    const key = uniqueKey();

    const result = await cli.run(["configs", "archive", key]);

    expect(result.exitCode).toEqual(2);
    expect(result.stdout).toEqual("");
    expect(result.stderr).toEqual(`Error: No config in ${cli.project.slug} has the key "${key}".\n`);
  });
});
