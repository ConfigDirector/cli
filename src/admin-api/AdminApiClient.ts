import { setTimeout as delay } from "node:timers/promises";
import * as v from "valibot";
import { version } from "../../package.json";
import type { CliError } from "../CliError.js";
import type { Invocation } from "../Invocation.js";
import { plural } from "../plural.js";
import {
  ApiAuthorizationError,
  ApiAuthorizationErrorBodySchema,
  ApiUnreachableError,
  ApiValidationError,
  ApiValidationErrorBodySchema,
  RepositoryLimitReachedBodySchema,
  RepositoryLimitReachedError,
  RequestRateLimitReachedAfterWaitsError,
  RequestRateLimitReachedError,
  ResourceNotFoundBodySchema,
  ResourceNotFoundError,
  ServiceSuspendedBodySchema,
  ServiceSuspendedError,
  UnexpectedApiResponseError,
} from "./admin-api-errors.js";
import { CopyPlanResponseSchema, type CopyConfigRequest, type CopyPlanResponse } from "./config-copy.js";
import {
  ExperimentRunsSchema,
  type ExperimentRun,
  type RunEndRequest,
  type ShipVariationRequest,
} from "./experiment-runs.js";
import {
  MetricInUseBodySchema,
  MetricKindInUseBodySchema,
  MetricSchema,
  type CreateMetricRequest,
  type DecidingExperiment,
  type ExperimentWithOpenRuns,
  type Metric,
  type UpdateMetricRequest,
} from "./metrics.js";
import { MetricTrendSchema, type MetricTrend, type MetricTrendQuery } from "./metric-trends.js";
import { CreatedConfigSchema, type CreateConfigRequest, type CreatedConfig } from "./config-creation.js";
import { retryDecisionAfter } from "./connection-failure-retry.js";
import { waitDecisionAfter } from "./request-rate-limit-wait.js";
import {
  ConfigWithTargetingRulesSchema,
  type ConfigWithTargetingRules,
} from "./config-with-targeting-rules.js";
import type { ConfigUsage } from "./config-usages.js";
import { ConfigInUseBodySchema } from "./prerequisites.js";
import {
  ListedScannedRepositorySchema,
  ScannedRepositorySchema,
  type ListedScannedRepository,
  type RepositoryScanUpload,
  type ScannedRepository,
} from "./scanned-repositories.js";
import {
  SegmentDefinitionSchema,
  SegmentInUseBodySchema,
  SegmentSchema,
  type Segment,
  type SegmentDefinition,
} from "./segments.js";
import { TargetingRulesReferenceSchema, type TargetingRulesReference } from "./targeting-rules-reference.js";
import {
  TrackedEventCountsSchema,
  TrackedEventTotalsSchema,
  type TrackedEventCounts,
  type TrackedEventsQuery,
  type TrackedEventTotals,
} from "./tracked-events.js";
import {
  ConfigEvaluationSchema,
  type EvaluateConfigRequest,
  type ReceivedConfigEvaluation,
} from "./config-evaluation.js";

const ProjectSchema = v.object({
  id: v.string(),
  name: v.string(),
  slug: v.string(),
  organizationId: v.string(),
  storeCodeSnippets: v.optional(v.boolean(), true),
});

export type Project = v.InferOutput<typeof ProjectSchema>;

const ProjectAccessSchema = v.variant("kind", [
  v.object({ kind: v.literal("all") }),
  v.object({ kind: v.literal("selected"), projectIds: v.array(v.string()) }),
]);

export type ProjectAccess = v.InferOutput<typeof ProjectAccessSchema>;

const ApiTokenKindSchema = v.picklist(["user", "organization"]);

export type ApiTokenKind = v.InferOutput<typeof ApiTokenKindSchema>;

const DescribedApiTokenSchema = v.object({
  name: v.string(),
  kind: v.optional(ApiTokenKindSchema, "user"),
  organization: v.object({ id: v.string(), name: v.string() }),
  permissions: v.array(v.string()),
  projectAccess: v.optional(ProjectAccessSchema, { kind: "all" }),
  expiresAt: v.nullable(v.string()),
});

export type DescribedApiToken = v.InferOutput<typeof DescribedApiTokenSchema>;

const configFields = {
  key: v.string(),
  deprecatedKeys: v.array(v.object({ key: v.string() })),
  role: v.string(),
  lifetime: v.string(),
  state: v.string(),
  client: v.boolean(),
  server: v.boolean(),
};

const EnumConfigSchema = v.object({
  ...configFields,
  type: v.literal("enum"),
  typeOptions: v.object({ valueType: v.string(), values: v.array(v.string()) }),
});

const ConfigSchema = v.variant("type", [
  EnumConfigSchema,
  v.object({ ...configFields, type: v.pipe(v.string(), v.notValue("enum")) }),
]);

export type Config = v.InferOutput<typeof ConfigSchema>;

type EnumConfig = v.InferOutput<typeof EnumConfigSchema>;

export const isEnumConfig = (config: Config): config is EnumConfig => config.type === "enum";

export type ListedConfig = { config: Config; receivedConfig: unknown };

const EnvironmentSchema = v.object({
  id: v.string(),
  slug: v.string(),
  name: v.string(),
  live: v.boolean(),
});

export type Environment = v.InferOutput<typeof EnvironmentSchema>;

const ConfigActivitySchema = v.object({
  latestEvaluations: v.array(
    v.object({
      environment: v.object({ slug: v.string() }),
      source: v.string(),
      sdkName: v.nullable(v.string()),
      sdkVersion: v.nullable(v.string()),
      time: v.pipe(v.string(), v.isoTimestamp()),
    }),
  ),
});

export type ConfigActivity = v.InferOutput<typeof ConfigActivitySchema>;

const TagSchema = v.object({ id: v.string(), name: v.string() });

export type Tag = v.InferOutput<typeof TagSchema>;

export type ConfigTagFilter =
  { form: "every-config" } | { form: "tagged"; tagIds: string[] } | { form: "untagged" };

const tagFilterQuery = (tagFilter: ConfigTagFilter): string => {
  switch (tagFilter.form) {
    case "every-config":
      return "";
    case "tagged":
      return `?${new URLSearchParams(tagFilter.tagIds.map((tagId): [string, string] => ["tagIds", tagId]))}`;
    case "untagged":
      return "?untagged=true";
  }
};

const trackedEventsQueryParametersOf = (query: TrackedEventsQuery): Record<string, string> => ({
  windowHours: String(query.windowHours),
  timezone: query.timezone,
  sdkKeyKind: query.sdkKeyKind,
});

const metricTrendQueryParametersOf = (query: MetricTrendQuery): URLSearchParams => {
  const parameters = new URLSearchParams({ firstDay: query.firstDay, lastDay: query.lastDay });
  if (query.funnelTimeLimitDays !== undefined) {
    parameters.append("funnelTimeLimitDays", String(query.funnelTimeLimitDays));
  }
  return parameters;
};

type ReplaceTargetingRulesRequest = { [field: string]: unknown; environmentId: string };

type CreateSegmentRequest = { [field: string]: unknown };

type UpdateSegmentRequest = { [field: string]: unknown; id: string };

type TargetingRulesReplacementOutcome = "replaced" | "not-found";

type ConfigArchiveOutcome =
  { outcome: "archived" } | { outcome: "not-found" } | { outcome: "in-use"; usages: ConfigUsage[] };

type SegmentDeletionOutcome =
  { outcome: "deleted" } | { outcome: "not-found" } | { outcome: "in-use"; usages: ConfigUsage[] };

type ScannedRepositoryRemovalOutcome = "removed" | "not-found";

type MetricUpdateOutcome =
  | { outcome: "updated"; metric: ParsedResponse<Metric> }
  | { outcome: "not-found" }
  | { outcome: "kind-in-use"; decidingExperiments: DecidingExperiment[] };

type MetricDeletionOutcome =
  | { outcome: "deleted" }
  | { outcome: "not-found" }
  | { outcome: "in-use"; experimentsWithOpenRuns: ExperimentWithOpenRuns[] };

const MissingResourceBodySchema = v.union([v.strictObject({}), ResourceNotFoundBodySchema]);

const readJsonBody = async (response: Response): Promise<unknown> => {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
};

const describeStatus = (response: Response): string => `HTTP ${response.status}`;

const failureFor = (url: string, response: Response, body: unknown): CliError => {
  switch (response.status) {
    case 400: {
      if (v.is(RepositoryLimitReachedBodySchema, body)) {
        return new RepositoryLimitReachedError();
      }
      const validationError = v.safeParse(ApiValidationErrorBodySchema, body);
      return validationError.success
        ? new ApiValidationError(validationError.output.errors)
        : new UnexpectedApiResponseError(url, describeStatus(response));
    }
    case 403: {
      const authorizationError = v.safeParse(ApiAuthorizationErrorBodySchema, body);
      return authorizationError.success
        ? new ApiAuthorizationError(authorizationError.output.code, authorizationError.output.error)
        : new UnexpectedApiResponseError(url, describeStatus(response));
    }
    case 404: {
      const notFoundError = v.safeParse(ResourceNotFoundBodySchema, body);
      return notFoundError.success
        ? new ResourceNotFoundError(notFoundError.output.code, notFoundError.output.error)
        : new UnexpectedApiResponseError(url, describeStatus(response));
    }
    case 429: {
      const retryAfterSeconds = response.headers.get("retry-after");
      return v.is(ServiceSuspendedBodySchema, body) && retryAfterSeconds !== null
        ? new ServiceSuspendedError(retryAfterSeconds)
        : new UnexpectedApiResponseError(url, describeStatus(response));
    }
    default:
      return new UnexpectedApiResponseError(url, describeStatus(response));
  }
};

type JsonRequest = { method: "GET" | "DELETE" } | { method: "POST" | "PUT" | "PATCH"; body: object };

type ReceivedResponse = { url: string; response: Response; body: unknown };

export type ParsedResponse<Body> = {
  responseBody: unknown;
  parsedBody: Body;
};

const isMissingResource = (received: ReceivedResponse): boolean =>
  received.response.status === 404 && v.is(MissingResourceBodySchema, received.body);

type SegmentInUseResponse = ReceivedResponse & { body: v.InferOutput<typeof SegmentInUseBodySchema> };

const isSegmentInUse = (received: ReceivedResponse): received is SegmentInUseResponse =>
  received.response.status === 409 && v.is(SegmentInUseBodySchema, received.body);

const segmentDeletionOutcomeOf = (received: ReceivedResponse): SegmentDeletionOutcome => {
  if (isMissingResource(received)) {
    return { outcome: "not-found" };
  }
  if (isSegmentInUse(received)) {
    return { outcome: "in-use", usages: received.body.usages };
  }
  if (!received.response.ok) {
    throw failureFor(received.url, received.response, received.body);
  }
  return { outcome: "deleted" };
};

type ConfigInUseResponse = ReceivedResponse & { body: v.InferOutput<typeof ConfigInUseBodySchema> };

const isConfigInUse = (received: ReceivedResponse): received is ConfigInUseResponse =>
  received.response.status === 409 && v.is(ConfigInUseBodySchema, received.body);

const configArchiveOutcomeOf = (received: ReceivedResponse): ConfigArchiveOutcome => {
  if (isMissingResource(received)) {
    return { outcome: "not-found" };
  }
  if (isConfigInUse(received)) {
    return { outcome: "in-use", usages: received.body.usages };
  }
  if (!received.response.ok) {
    throw failureFor(received.url, received.response, received.body);
  }
  return { outcome: "archived" };
};

type MetricKindInUseResponse = ReceivedResponse & { body: v.InferOutput<typeof MetricKindInUseBodySchema> };

const isMetricKindInUse = (received: ReceivedResponse): received is MetricKindInUseResponse =>
  received.response.status === 409 && v.is(MetricKindInUseBodySchema, received.body);

const metricUpdateOutcomeOf = (received: ReceivedResponse): MetricUpdateOutcome => {
  if (isMissingResource(received)) {
    return { outcome: "not-found" };
  }
  if (isMetricKindInUse(received)) {
    return { outcome: "kind-in-use", decidingExperiments: received.body.usages };
  }
  return { outcome: "updated", metric: parsedResponseOf(received, MetricSchema) };
};

type MetricInUseResponse = ReceivedResponse & { body: v.InferOutput<typeof MetricInUseBodySchema> };

const isMetricInUse = (received: ReceivedResponse): received is MetricInUseResponse =>
  received.response.status === 409 && v.is(MetricInUseBodySchema, received.body);

const metricDeletionOutcomeOf = (received: ReceivedResponse): MetricDeletionOutcome => {
  if (isMissingResource(received)) {
    return { outcome: "not-found" };
  }
  if (isMetricInUse(received)) {
    return { outcome: "in-use", experimentsWithOpenRuns: received.body.usages };
  }
  if (!received.response.ok) {
    throw failureFor(received.url, received.response, received.body);
  }
  return { outcome: "deleted" };
};

const parsedResponseOf = <TSchema extends v.GenericSchema>(
  { url, response, body }: ReceivedResponse,
  schema: TSchema,
): ParsedResponse<v.InferOutput<TSchema>> => {
  if (!response.ok) {
    throw failureFor(url, response, body);
  }
  const parsedBody = v.safeParse(schema, body);
  if (!parsedBody.success) {
    throw new UnexpectedApiResponseError(url, `an ${describeStatus(response)} response the CLI cannot read`);
  }
  return { responseBody: body, parsedBody: parsedBody.output };
};

const requestRateLimitWaitLine = (waitSeconds: number): string =>
  "The Admin API's request rate limit was reached. " +
  `Waiting ${waitSeconds} ${plural(waitSeconds, "second", "seconds")} before trying again.\n`;

export class AdminApiClient {
  constructor(
    private readonly connection: { baseUrl: string; token: string },
    private readonly invocation: Pick<Invocation, "stderr" | "wait">,
  ) {}

  public describeApiToken(): Promise<ParsedResponse<DescribedApiToken>> {
    return this.get("/v1/api-token", DescribedApiTokenSchema);
  }

  public listProjects(): Promise<ParsedResponse<Project[]>> {
    return this.get("/v1/projects", v.array(ProjectSchema));
  }

  public async listConfigs(projectId: string, tagFilter: ConfigTagFilter): Promise<ListedConfig[]> {
    const { parsedBody: configs, responseBody } = await this.get(
      `/v1/projects/${encodeURIComponent(projectId)}/configs${tagFilterQuery(tagFilter)}`,
      v.array(ConfigSchema),
    );
    const receivedConfigs = v.parse(v.array(v.unknown()), responseBody);
    return configs.map((config, index) => ({ config, receivedConfig: receivedConfigs[index] }));
  }

  public listEnvironments(projectId: string): Promise<ParsedResponse<Environment[]>> {
    return this.get(`/v1/projects/${encodeURIComponent(projectId)}/environments`, v.array(EnvironmentSchema));
  }

  public getConfig(
    projectId: string,
    configKey: string,
  ): Promise<ParsedResponse<ConfigWithTargetingRules> | undefined> {
    return this.getIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/configs/${encodeURIComponent(configKey)}`,
      ConfigWithTargetingRulesSchema,
    );
  }

  public getConfigActivity(
    projectId: string,
    configKey: string,
  ): Promise<ParsedResponse<ConfigActivity> | undefined> {
    return this.getIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/configs/${encodeURIComponent(configKey)}/activity`,
      ConfigActivitySchema,
    );
  }

  public listSegments(projectId: string): Promise<ParsedResponse<Segment[]>> {
    return this.get(`/v1/projects/${encodeURIComponent(projectId)}/segments`, v.array(SegmentSchema));
  }

  public getSegment(
    projectId: string,
    segmentKey: string,
  ): Promise<ParsedResponse<SegmentDefinition> | undefined> {
    return this.getIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/segments/${encodeURIComponent(segmentKey)}`,
      SegmentDefinitionSchema,
    );
  }

  public createSegment(
    projectId: string,
    request: CreateSegmentRequest,
  ): Promise<ParsedResponse<SegmentDefinition>> {
    return this.requestJson(
      `/v1/projects/${encodeURIComponent(projectId)}/segments`,
      SegmentDefinitionSchema,
      { method: "POST", body: request },
    );
  }

  public updateSegment(
    projectId: string,
    segmentKey: string,
    request: UpdateSegmentRequest,
  ): Promise<ParsedResponse<SegmentDefinition> | undefined> {
    return this.requestIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/segments/${encodeURIComponent(segmentKey)}`,
      SegmentDefinitionSchema,
      { method: "PUT", body: request },
    );
  }

  public async deleteSegment(projectId: string, segmentKey: string): Promise<SegmentDeletionOutcome> {
    return segmentDeletionOutcomeOf(
      await this.send(
        `/v1/projects/${encodeURIComponent(projectId)}/segments/${encodeURIComponent(segmentKey)}`,
        { method: "DELETE" },
      ),
    );
  }

  public listMetrics(projectId: string): Promise<ParsedResponse<Metric[]>> {
    return this.get(`/v1/projects/${encodeURIComponent(projectId)}/metrics`, v.array(MetricSchema));
  }

  public async listMetricsWithEventName(
    projectId: string,
    eventName: string,
  ): Promise<ParsedResponse<Metric>[]> {
    const { parsedBody: metrics, responseBody } = await this.get(
      `/v1/projects/${encodeURIComponent(projectId)}/metrics?${new URLSearchParams({ eventName })}`,
      v.array(MetricSchema),
    );
    const receivedMetrics = v.parse(v.array(v.unknown()), responseBody);
    return metrics.flatMap((metric, index) =>
      metric.eventName === eventName ? [{ parsedBody: metric, responseBody: receivedMetrics[index] }] : [],
    );
  }

  public getMetric(projectId: string, metricId: string): Promise<ParsedResponse<Metric> | undefined> {
    return this.getIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/metrics/${encodeURIComponent(metricId)}`,
      MetricSchema,
    );
  }

  public createMetric(projectId: string, request: CreateMetricRequest): Promise<ParsedResponse<Metric>> {
    return this.requestJson(`/v1/projects/${encodeURIComponent(projectId)}/metrics`, MetricSchema, {
      method: "POST",
      body: request,
    });
  }

  public async updateMetric(
    projectId: string,
    metricId: string,
    request: UpdateMetricRequest,
  ): Promise<MetricUpdateOutcome> {
    return metricUpdateOutcomeOf(
      await this.send(
        `/v1/projects/${encodeURIComponent(projectId)}/metrics/${encodeURIComponent(metricId)}`,
        {
          method: "PATCH",
          body: request,
        },
      ),
    );
  }

  public async deleteMetric(projectId: string, metricId: string): Promise<MetricDeletionOutcome> {
    return metricDeletionOutcomeOf(
      await this.send(
        `/v1/projects/${encodeURIComponent(projectId)}/metrics/${encodeURIComponent(metricId)}`,
        {
          method: "DELETE",
        },
      ),
    );
  }

  public listTrackedEvents(
    projectId: string,
    environmentId: string,
    query: TrackedEventsQuery,
  ): Promise<ParsedResponse<TrackedEventTotals>> {
    return this.get(
      `/v1/projects/${encodeURIComponent(projectId)}/environments/${encodeURIComponent(environmentId)}/tracked-events?${new URLSearchParams(trackedEventsQueryParametersOf(query))}`,
      TrackedEventTotalsSchema,
    );
  }

  public getTrackedEventCounts(
    projectId: string,
    environmentId: string,
    eventName: string,
    query: TrackedEventsQuery,
  ): Promise<ParsedResponse<TrackedEventCounts>> {
    return this.get(
      `/v1/projects/${encodeURIComponent(projectId)}/environments/${encodeURIComponent(environmentId)}/tracked-events/counts?${new URLSearchParams({ name: eventName, ...trackedEventsQueryParametersOf(query) })}`,
      TrackedEventCountsSchema,
    );
  }

  public getMetricTrend(
    projectId: string,
    environmentId: string,
    metricId: string,
    query: MetricTrendQuery,
  ): Promise<ParsedResponse<MetricTrend>> {
    return this.get(
      `/v1/projects/${encodeURIComponent(projectId)}/environments/${encodeURIComponent(environmentId)}/metrics/${encodeURIComponent(metricId)}/trend?${metricTrendQueryParametersOf(query)}`,
      MetricTrendSchema,
    );
  }

  public async findTagByName(projectId: string, name: string): Promise<Tag | undefined> {
    return (
      await this.getIfFound(
        `/v1/projects/${encodeURIComponent(projectId)}/tags/by-name?${new URLSearchParams({ name })}`,
        TagSchema,
      )
    )?.parsedBody;
  }

  public async createTag(projectId: string, name: string): Promise<Tag> {
    return (
      await this.requestJson(`/v1/projects/${encodeURIComponent(projectId)}/tags`, TagSchema, {
        method: "POST",
        body: { name },
      })
    ).parsedBody;
  }

  public createConfig(
    projectId: string,
    request: CreateConfigRequest,
  ): Promise<ParsedResponse<CreatedConfig>> {
    return this.requestJson(`/v1/projects/${encodeURIComponent(projectId)}/configs`, CreatedConfigSchema, {
      method: "POST",
      body: request,
    });
  }

  public copyConfig(
    projectId: string,
    configKey: string,
    request: CopyConfigRequest,
  ): Promise<ParsedResponse<CopyPlanResponse> | undefined> {
    return this.requestIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/configs/${encodeURIComponent(configKey)}/copy`,
      CopyPlanResponseSchema,
      { method: "POST", body: request },
    );
  }

  public listRuns(
    projectId: string,
    configKey: string,
    environmentId: string,
  ): Promise<ParsedResponse<ExperimentRun[]> | undefined> {
    return this.getIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/configs/${encodeURIComponent(configKey)}/environments/${encodeURIComponent(environmentId)}/runs`,
      ExperimentRunsSchema,
    );
  }

  public shipVariation(
    projectId: string,
    configKey: string,
    environmentId: string,
    request: ShipVariationRequest,
  ): Promise<ParsedResponse<ConfigWithTargetingRules> | undefined> {
    return this.requestIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/configs/${encodeURIComponent(configKey)}/environments/${encodeURIComponent(environmentId)}/ship`,
      ConfigWithTargetingRulesSchema,
      { method: "POST", body: request },
    );
  }

  public stopRun(
    projectId: string,
    configKey: string,
    environmentId: string,
    request: RunEndRequest,
  ): Promise<ParsedResponse<ConfigWithTargetingRules> | undefined> {
    return this.requestIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/configs/${encodeURIComponent(configKey)}/environments/${encodeURIComponent(environmentId)}/stop`,
      ConfigWithTargetingRulesSchema,
      { method: "POST", body: request },
    );
  }

  public async evaluateConfig(
    projectId: string,
    configKey: string,
    request: EvaluateConfigRequest,
  ): Promise<ReceivedConfigEvaluation> {
    const { responseBody, parsedBody } = await this.requestJson(
      `/v1/projects/${encodeURIComponent(projectId)}/configs/${encodeURIComponent(configKey)}/evaluate`,
      ConfigEvaluationSchema,
      { method: "POST", body: request },
    );
    return { evaluation: parsedBody, responseBody };
  }

  public getTargetingRulesReference(): Promise<ParsedResponse<TargetingRulesReference>> {
    return this.get("/v1/targeting-rules-reference", TargetingRulesReferenceSchema);
  }

  public async replaceTargetingRules(
    projectId: string,
    configKey: string,
    request: ReplaceTargetingRulesRequest,
  ): Promise<TargetingRulesReplacementOutcome> {
    const response = await this.requestIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/configs/${encodeURIComponent(configKey)}/targets`,
      v.unknown(),
      { method: "PUT", body: request },
    );
    return response === undefined ? "not-found" : "replaced";
  }

  public uploadRepositoryScan(
    projectId: string,
    repositoryName: string,
    upload: RepositoryScanUpload,
  ): Promise<ParsedResponse<ScannedRepository>> {
    return this.requestJson(
      `/v1/projects/${encodeURIComponent(projectId)}/repositories/${encodeURIComponent(repositoryName)}`,
      ScannedRepositorySchema,
      { method: "PUT", body: upload },
    );
  }

  public listScannedRepositories(projectId: string): Promise<ParsedResponse<ListedScannedRepository[]>> {
    return this.get(
      `/v1/projects/${encodeURIComponent(projectId)}/repositories`,
      v.array(ListedScannedRepositorySchema),
    );
  }

  public async removeScannedRepository(
    projectId: string,
    repositoryName: string,
  ): Promise<ScannedRepositoryRemovalOutcome> {
    const response = await this.requestIfFound(
      `/v1/projects/${encodeURIComponent(projectId)}/repositories/${encodeURIComponent(repositoryName)}`,
      v.unknown(),
      { method: "DELETE" },
    );
    return response === undefined ? "not-found" : "removed";
  }

  public async archiveConfig(projectId: string, configKey: string): Promise<ConfigArchiveOutcome> {
    return configArchiveOutcomeOf(
      await this.send(
        `/v1/projects/${encodeURIComponent(projectId)}/configs/${encodeURIComponent(configKey)}`,
        { method: "DELETE" },
      ),
    );
  }

  private get<TSchema extends v.GenericSchema>(
    path: string,
    schema: TSchema,
  ): Promise<ParsedResponse<v.InferOutput<TSchema>>> {
    return this.requestJson(path, schema, { method: "GET" });
  }

  private getIfFound<TSchema extends v.GenericSchema>(
    path: string,
    schema: TSchema,
  ): Promise<ParsedResponse<v.InferOutput<TSchema>> | undefined> {
    return this.requestIfFound(path, schema, { method: "GET" });
  }

  private async requestIfFound<TSchema extends v.GenericSchema>(
    path: string,
    schema: TSchema,
    request: JsonRequest,
  ): Promise<ParsedResponse<v.InferOutput<TSchema>> | undefined> {
    const received = await this.send(path, request);
    return isMissingResource(received) ? undefined : parsedResponseOf(received, schema);
  }

  private async requestJson<TSchema extends v.GenericSchema>(
    path: string,
    schema: TSchema,
    request: JsonRequest,
  ): Promise<ParsedResponse<v.InferOutput<TSchema>>> {
    return parsedResponseOf(await this.send(path, request), schema);
  }

  private async send(path: string, request: JsonRequest): Promise<ReceivedResponse> {
    const url = `${this.connection.baseUrl}${path}`;
    for (let waitsMade = 0; ; waitsMade += 1) {
      const response = await this.fetchResponse(url, request);
      const body = await readJsonBody(response);
      const wait = waitDecisionAfter(response, body, waitsMade);
      switch (wait.decision) {
        case "use-answer":
          return { url, response, body };
        case "give-up-without-waiting":
          throw new RequestRateLimitReachedError(wait.apiMessage);
        case "give-up-after-waits":
          throw new RequestRateLimitReachedAfterWaitsError(wait.apiMessage);
        case "wait-and-retry":
          this.invocation.stderr.write(requestRateLimitWaitLine(wait.waitSeconds));
          await this.invocation.wait(wait.waitSeconds * 1_000);
      }
    }
  }

  private async fetchResponse(url: string, request: JsonRequest): Promise<Response> {
    const headers = {
      Accept: "application/json",
      Authorization: `Bearer ${this.connection.token}`,
      "User-Agent": `configdirector-cli/${version}`,
      "X-SourceClient": "cli",
    };
    const requestInit =
      "body" in request
        ? {
            method: request.method,
            headers: { ...headers, "Content-Type": "application/json" },
            body: JSON.stringify(request.body),
          }
        : { method: request.method, headers };
    for (let attemptsMade = 1; ; attemptsMade += 1) {
      try {
        return await fetch(url, requestInit);
      } catch (failure) {
        const retry = retryDecisionAfter(request.method, failure, attemptsMade);
        switch (retry.decision) {
          case "give-up":
            throw new ApiUnreachableError(this.connection.baseUrl, failure);
          case "retry":
            await delay(retry.waitMilliseconds);
        }
      }
    }
  }
}
