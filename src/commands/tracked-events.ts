import type { AdminApiClient, Project } from "../admin-api/AdminApiClient.js";
import type { TrackedEventsQuery } from "../admin-api/tracked-events.js";
import type { ListingOptions } from "../aligned-columns.js";
import type { CommandContext, CommandOutput } from "../CommandContext.js";
import { findEnvironmentBySlug } from "../environment-selection.js";
import { ExitCode } from "../ExitCode.js";
import { connectToLinkedProject } from "../project-selection.js";
import type { SdkKeyKindSelection } from "../tracked-events/sdk-key-kind-selection.js";
import {
  trackedEventCountsLines,
  trackedEventTotalsLines,
  type CountedTrackedEvents,
} from "../tracked-events/tracked-event-text.js";
import {
  trackedEventWindowNamed,
  type TrackedEventWindowName,
} from "../tracked-events/tracked-event-window.js";

type TrackedEventsReadOptions = {
  environment: string;
  window: TrackedEventWindowName;
  sdkKeyKind: SdkKeyKindSelection;
};

const countedTrackedEventsOf = async (
  client: AdminApiClient,
  project: Project,
  options: TrackedEventsReadOptions,
): Promise<CountedTrackedEvents> => ({
  environment: await findEnvironmentBySlug(client, project, options.environment),
  window: trackedEventWindowNamed(options.window),
  sdkKeyKind: options.sdkKeyKind,
});

const trackedEventsQueryOf = (counted: CountedTrackedEvents): TrackedEventsQuery => ({
  windowHours: counted.window.hours,
  timezone: "UTC",
  sdkKeyKind: counted.sdkKeyKind,
});

export const listTrackedEvents = async (
  context: CommandContext,
  _commandArguments: readonly [],
  options: TrackedEventsReadOptions & ListingOptions,
): Promise<CommandOutput> => {
  const { client, project } = await connectToLinkedProject(context);
  const counted = await countedTrackedEventsOf(client, project, options);
  const { parsedBody: totals, responseBody } = await client.listTrackedEvents(
    project.id,
    counted.environment.id,
    trackedEventsQueryOf(counted),
  );

  return {
    json: responseBody,
    text: [...trackedEventTotalsLines(totals, counted, options), ""].join("\n"),
    exitCode: ExitCode.success,
  };
};

export const getTrackedEventCounts = async (
  context: CommandContext,
  [eventName]: readonly [string],
  options: TrackedEventsReadOptions,
): Promise<CommandOutput> => {
  const { client, project } = await connectToLinkedProject(context);
  const counted = await countedTrackedEventsOf(client, project, options);
  const { parsedBody: counts, responseBody } = await client.getTrackedEventCounts(
    project.id,
    counted.environment.id,
    eventName,
    trackedEventsQueryOf(counted),
  );

  return {
    json: responseBody,
    text: [...trackedEventCountsLines(eventName, counts, counted), ""].join("\n"),
    exitCode: ExitCode.success,
  };
};
