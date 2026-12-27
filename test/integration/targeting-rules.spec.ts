import { describe, expect, it } from "vitest";
import { writeRepositoryFile } from "../support/repository-files.js";
import { adminApiUnderTest, firstEnvironmentOf } from "./support/admin-api-under-test.js";
import { jsonOf, startCliUnderTest, uniqueKey, type CliUnderTest } from "./support/built-cli.js";
import {
  createBooleanFlag,
  createPrerequisiteAndDependentConfig,
  proPlanRulesFile,
} from "./support/fixtures.js";

type Target = {
  environment: { slug: string };
  rules: object[];
  defaultValue: string;
  prerequisites: object[];
  prerequisitesNotMetValue?: string;
};

type ConfigWithTargets = { targets: Target[] };

const readTarget = async (cli: CliUnderTest, key: string, environmentSlug: string): Promise<Target> => {
  const config = jsonOf(await cli.run(["configs", "get", key, "--json"])) as ConfigWithTargets;
  const target = config.targets.find((candidate) => candidate.environment.slug === environmentSlug);
  if (target === undefined) {
    throw new Error(`${key} has no targeting rules in ${environmentSlug}.`);
  }
  return target;
};

type TargetingRulesReference = {
  conditionKinds: string[];
  operatorsByTargetType: Record<string, string[]>;
  prerequisiteOperators: string[];
};

describe.skipIf(adminApiUnderTest() === undefined)("targeting-rules against the Admin API", () => {
  it("replaces a config's targeting rules in one environment with the rules of a file", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const key = await createBooleanFlag(cli);
    await writeRepositoryFile(cli.sandbox.workingDirectory, "rules.json", JSON.stringify(proPlanRulesFile));

    const result = await cli.run([
      "targeting-rules",
      "set",
      key,
      "--environment",
      environment.slug,
      "--rules",
      "rules.json",
    ]);

    expect(result.exitCode).toEqual(0);
    const config = jsonOf(await cli.run(["configs", "get", key, "--json"])) as ConfigWithTargets;
    const target = config.targets.find((candidate) => candidate.environment.slug === environment.slug);
    expect(target?.rules).toEqual([
      expect.objectContaining({
        id: expect.any(String),
        type: "conditional",
        target: "value",
        value: true,
        conditions: [
          expect.objectContaining({ id: expect.any(String), trait: "/plan", targetValues: ["pro"] }),
        ],
      }),
    ]);
  });

  it("stores the prerequisite and not-met value of a file, and changes nothing when the target read back is saved", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);

    const { prerequisiteConfig, dependentConfigKey } = await createPrerequisiteAndDependentConfig(
      cli,
      environment.slug,
    );

    const savedTarget = await readTarget(cli, dependentConfigKey, environment.slug);
    expect(savedTarget.prerequisites).toEqual([
      {
        configId: prerequisiteConfig.id,
        configKey: prerequisiteConfig.key,
        operator: "is one of",
        targetValues: ["true"],
      },
    ]);
    expect(savedTarget.prerequisitesNotMetValue).toEqual("false");
    await writeRepositoryFile(cli.sandbox.workingDirectory, "target.json", JSON.stringify(savedTarget));

    const result = await cli.run([
      "targeting-rules",
      "set",
      dependentConfigKey,
      "--environment",
      environment.slug,
      "--rules",
      "target.json",
    ]);

    expect(result.stderr).toEqual("");
    expect(result.exitCode).toEqual(0);
    expect(await readTarget(cli, dependentConfigKey, environment.slug)).toEqual(savedTarget);
  });

  it("keeps the prerequisite and not-met value when only a rule of the target read back is changed", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const { dependentConfigKey } = await createPrerequisiteAndDependentConfig(cli, environment.slug);
    const savedTarget = await readTarget(cli, dependentConfigKey, environment.slug);
    await writeRepositoryFile(
      cli.sandbox.workingDirectory,
      "target.json",
      JSON.stringify({ ...savedTarget, rules: savedTarget.rules.map((rule) => ({ ...rule, value: false })) }),
    );

    const result = await cli.run([
      "targeting-rules",
      "set",
      dependentConfigKey,
      "--environment",
      environment.slug,
      "--rules",
      "target.json",
    ]);

    expect(result.stderr).toEqual("");
    expect(result.exitCode).toEqual(0);
    const changedTarget = await readTarget(cli, dependentConfigKey, environment.slug);
    expect(changedTarget.rules).toEqual([expect.objectContaining({ value: false })]);
    expect(changedTarget.prerequisites).toEqual(savedTarget.prerequisites);
    expect(changedTarget.prerequisitesNotMetValue).toEqual("false");
  });

  it("exits 2 naming the prerequisite config when a prerequisite would create a dependency loop", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const { prerequisiteConfig, dependentConfigKey } = await createPrerequisiteAndDependentConfig(
      cli,
      environment.slug,
    );
    const dependentConfig = jsonOf(await cli.run(["configs", "get", dependentConfigKey, "--json"])) as {
      id: string;
    };
    await writeRepositoryFile(
      cli.sandbox.workingDirectory,
      "loop.json",
      JSON.stringify({
        defaultValue: false,
        rules: [],
        prerequisites: [{ configId: dependentConfig.id, operator: "is one of", targetValues: [true] }],
        prerequisitesNotMetValue: false,
      }),
    );

    const result = await cli.run([
      "targeting-rules",
      "set",
      prerequisiteConfig.key,
      "--environment",
      environment.slug,
      "--rules",
      "loop.json",
    ]);

    expect(result.exitCode).toEqual(2);
    expect(result.stdout).toEqual("");
    expect(result.stderr).toContain(`prerequisites.0.configId: The config ${dependentConfigKey} `);
    expect((await readTarget(cli, prerequisiteConfig.key, environment.slug)).prerequisites).toEqual([]);
  });

  it("exits 2 saying no config has the key when targeting-rules set names a missing config", async () => {
    const cli = await startCliUnderTest();
    const environment = await firstEnvironmentOf(cli.adminApi, cli.project);
    const key = uniqueKey();
    await writeRepositoryFile(cli.sandbox.workingDirectory, "rules.json", JSON.stringify(proPlanRulesFile));

    const result = await cli.run([
      "targeting-rules",
      "set",
      key,
      "--environment",
      environment.slug,
      "--rules",
      "rules.json",
    ]);

    expect(result.exitCode).toEqual(2);
    expect(result.stdout).toEqual("");
    expect(result.stderr).toEqual(`Error: No config in ${cli.project.slug} has the key "${key}".\n`);
  });

  it("shows the condition kinds, the operators of each target type and the prerequisite operators", async () => {
    const cli = await startCliUnderTest();

    const reference = jsonOf(
      await cli.run(["targeting-rules", "reference", "--json"]),
    ) as TargetingRulesReference;

    expect(reference.conditionKinds).toEqual(expect.arrayContaining(["attribute", "segment"]));
    expect(reference.operatorsByTargetType.text).toEqual(expect.arrayContaining(["is one of"]));
    expect(reference.prerequisiteOperators).toEqual(["is one of", "is NOT one of"]);
  });
});
