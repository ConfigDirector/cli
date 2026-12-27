import { describe, expect, it } from "vitest";
import { run } from "../src/run.js";
import {
  configNotFound,
  projectPath,
  requestLinesOf,
  startBrowseAdminApi,
} from "./support/browse-admin-api.js";
import { productionEnvironment, testEnvironment } from "./support/evaluate-admin-api.js";
import { createSandbox } from "./support/sandbox.js";

const archiveConfig = async (baseUrl: string, commandLineArguments: string[]) => {
  const sandbox = await createSandbox();
  const invocation = sandbox.invocation({
    commandLineArguments: [
      "configs",
      "archive",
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

describe("configs archive", () => {
  it("archives the config with no read of it first and says it can be restored from the dashboard for 30 days", async () => {
    const adminApi = await startBrowseAdminApi({ "/configs/new-checkout": { status: 204 } });

    const { exitCode, stdout, stderr } = await archiveConfig(adminApi.baseUrl, ["new-checkout"]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(stdout.split("\n")).toEqual([
      "Archived new-checkout in web-app. It can be restored from the dashboard for 30 days.",
      "",
    ]);
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `DELETE ${projectPath("/configs/new-checkout")}`,
    ]);
  });

  it("sends the archive request with the bearer token and the cli source client", async () => {
    const adminApi = await startBrowseAdminApi({ "/configs/new-checkout": { status: 204 } });

    await archiveConfig(adminApi.baseUrl, ["new-checkout"]);

    const deleteRequest = adminApi.receivedRequests.find((request) => request.method === "DELETE");
    expect({
      authorization: deleteRequest?.headers.authorization,
      sourceClient: deleteRequest?.headers["x-sourceclient"],
    }).toEqual({
      authorization: "Bearer cd_flag_token",
      sourceClient: "cli",
    });
  });

  it("prints the archived config's key as given, and nothing else, with --json", async () => {
    const adminApi = await startBrowseAdminApi({ "/configs/new-checkout": { status: 204 } });

    const { exitCode, stdout, stderr } = await archiveConfig(adminApi.baseUrl, ["new-checkout", "--json"]);

    expect(exitCode).toEqual(0);
    expect(stderr).toEqual("");
    expect(JSON.parse(stdout)).toEqual({ archivedConfigKey: "new-checkout" });
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `DELETE ${projectPath("/configs/new-checkout")}`,
    ]);
  });
});

const configInUse = {
  status: 409,
  body: {
    error: "The config is a prerequisite of 2 configs",
    code: "CONFIG_IN_USE",
    refusedChange: { change: "archive" },
    usages: [
      {
        configId: "config-express-pay",
        configKey: "express-pay",
        environmentIds: [productionEnvironment.id],
      },
      {
        configId: "config-gift-wrap",
        configKey: "gift-wrap",
        environmentIds: [testEnvironment.id, productionEnvironment.id],
      },
    ],
  },
};

describe("configs archive failures", () => {
  it("exits 2 saying no config in the project has the key, with no further request, when the API answers 404 with an empty body", async () => {
    const adminApi = await startBrowseAdminApi({ "/configs/new-chekout": { status: 404, body: {} } });

    const { exitCode, stdout, stderr } = await archiveConfig(adminApi.baseUrl, ["new-chekout"]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual('Error: No config in web-app has the key "new-chekout".\n');
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `DELETE ${projectPath("/configs/new-chekout")}`,
    ]);
  });

  it("exits 2 saying no config in the project has the key, with no further request, when the API answers 404 with CONFIG_NOT_FOUND", async () => {
    const adminApi = await startBrowseAdminApi({ "/configs/new-chekout": configNotFound("new-chekout") });

    const { exitCode, stdout, stderr } = await archiveConfig(adminApi.baseUrl, ["new-chekout"]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual('Error: No config in web-app has the key "new-chekout".\n');
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `DELETE ${projectPath("/configs/new-chekout")}`,
    ]);
  });

  it("exits 2 naming each config that has the config as a prerequisite and their environments by slug when the API refuses with CONFIG_IN_USE", async () => {
    const adminApi = await startBrowseAdminApi({ "/configs/new-checkout": configInUse });

    const { exitCode, stdout, stderr } = await archiveConfig(adminApi.baseUrl, ["new-checkout"]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr.split("\n")).toEqual([
      "Error: The config new-checkout is a prerequisite of 2 configs, so it was not archived:",
      "  express-pay in production",
      "  gift-wrap in test, production",
      "Remove it from their prerequisites first, with configdirector targeting-rules set.",
      "",
    ]);
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `DELETE ${projectPath("/configs/new-checkout")}`,
      `GET ${projectPath("/environments")}`,
    ]);
  });

  it("names the environments of the CONFIG_IN_USE refusal by id when the token cannot read environments", async () => {
    const adminApi = await startBrowseAdminApi({
      "/configs/new-checkout": configInUse,
      "/environments": {
        status: 403,
        body: {
          error: "The API token is missing the `environments:read` permission.",
          code: "INSUFFICIENT_PERMISSIONS",
        },
      },
    });

    const { exitCode, stdout, stderr } = await archiveConfig(adminApi.baseUrl, ["new-checkout"]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr.split("\n").slice(1, 3)).toEqual([
      `  express-pay in ${productionEnvironment.id}`,
      `  gift-wrap in ${testEnvironment.id}, ${productionEnvironment.id}`,
    ]);
  });

  it("exits 2 reporting an unexpected response, with no further request, when the API answers 409 for another reason", async () => {
    const adminApi = await startBrowseAdminApi({
      "/configs/new-checkout": { status: 409, body: { error: "Try again", code: "CONFLICT" } },
    });

    const { exitCode, stdout, stderr } = await archiveConfig(adminApi.baseUrl, ["new-checkout"]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toContain("HTTP 409");
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `DELETE ${projectPath("/configs/new-checkout")}`,
    ]);
  });

  it("exits 2 naming the missing permission when the token cannot archive configs", async () => {
    const adminApi = await startBrowseAdminApi({
      "/configs/new-checkout": {
        status: 403,
        body: {
          error: "The API token is missing the `configs:archive` permission.",
          code: "INSUFFICIENT_PERMISSIONS",
        },
      },
    });

    const { exitCode, stdout, stderr } = await archiveConfig(adminApi.baseUrl, ["new-checkout"]);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toEqual(
      "Error: The Admin API refused the request: The API token is missing the `configs:archive` permission. (INSUFFICIENT_PERMISSIONS)\n",
    );
    expect(requestLinesOf(adminApi)).toEqual([
      "GET /v1/projects",
      `DELETE ${projectPath("/configs/new-checkout")}`,
    ]);
  });
});

describe("configs archive usage errors", () => {
  it("exits 2 without a request when the key is missing", async () => {
    const adminApi = await startBrowseAdminApi();

    const { exitCode, stdout, stderr } = await archiveConfig(adminApi.baseUrl, []);

    expect(exitCode).toEqual(2);
    expect(stdout).toEqual("");
    expect(stderr).toContain("missing required argument 'key'");
    expect(adminApi.receivedRequests).toEqual([]);
  });
});
