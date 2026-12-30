# Changelog

All notable changes to `@configdirector/cli` are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.30.0] - 2026-12-30

### Added

- `configdirector configs get` shows a config's prerequisites in each environment before its rules, each with the prerequisite config's key and ID, the operator and the target values, as in `Prerequisite: new-checkout (5d0e6c1a-9b7e-4f2a-8c3d-1e2f3a4b5c6d) is one of true`, then the not-met value, which a context that fails a prerequisite is served. `configs ship` and `configs stop` show them with the rules they print.
- `configs get` lists the configs that have the config as a prerequisite, with their environments, under `Prerequisite of 2 configs:`.
- `configdirector targeting-rules set` says how many prerequisites it wrote, and the not-met value, when the file holds `prerequisites` and `prerequisitesNotMetValue`. An entry of `targets` in `configs get --json` holds both, so editing its rules and writing it back keeps them. A file without them removes the prerequisites the config has in that environment. Earlier versions also remove a config's prerequisites when they save targeting rules from a file without those fields, and say nothing about it. When ConfigDirector refuses a prerequisite config, for example because it would create a dependency loop, the reason names it.
- `targeting-rules reference` lists the operators a prerequisite takes and the types a prerequisite config can have.
- `configdirector configs copy` prints each prerequisite the copy dropped, with the reason, on its environment's line, and says when the environment has no prerequisites left.

### Changed

- `configdirector configs archive` lists the configs that have the config as a prerequisite, with their environments, when ConfigDirector refuses to archive it for that reason. Earlier versions show only the status 409.
- `configdirector evaluate` says when a context was served the not-met value, and names the prerequisite that is not met, as in `false, the not-met value: the prerequisite new-checkout is not met`. Earlier versions say that the default targeting rule served it.

## [0.29.0] - 2026-12-18

### Added

- `configdirector metrics trend [event name] --environment <slug>` shows a metric's trend: one line for each UTC day with its numbers, oldest first, under a header row. A metric of one event name shows the contexts seen, the kinds it reports (conversion, count per context, value per context), then its events, their value and the contexts that reported it; a ratio shows the ratio and its numerator and denominator; a funnel its share and the contexts that started and finished it; a retention metric its share and the contexts first seen and those that came back. The first line names the metric, the environment and the days, and the second says when the trend is counted up to. After the days it says from which day a funnel's contexts can still finish, from which day a retention metric's share is not ready yet, and when a daily cap of tracked events was reached. A metric whose trend is still being counted back, or with no events in the days read, says so. Name the metric by its event name, or by its id with `--id`, as for `metrics get`.
- It shows the last 30 UTC days up to today unless `--days` gives from 1 to 397. `--funnel-time-limit-days` gives a funnel from 1 to 30 days for a context to reach the last step, 7 when it is left out; ConfigDirector refuses it for any other metric. `--json` prints the Admin API's response as received. It needs `projects:read`, `environments:read` and `metrics:read`.

### Changed

- `metrics create --help` says that a run counts a metric with a filter or a value field, and every ratio, funnel and retention metric, from the moment it is attached, while its trend counts it from its creation. `metrics delete --help` says that the metric's trend is deleted with it, for good.

## [0.28.0] - 2026-12-05

### Added

- `configdirector tracked-events list --environment <slug>` lists the event names an environment received through `track`, most received first, each with how many events arrived, how many of them carried a context, when the last one arrived and how many metrics read it, under a header row that `--no-headers` leaves out. After the list it says how many events the other names, less received, add up to, when the environment received more names than it counts one by one, and when a daily cap of tracked events was reached, since the events reported after it were not counted. An environment that received nothing says so.
- `configdirector tracked-events get <name> --environment <slug>` counts one event name: how many events arrived, how many carried a context, when the last one arrived, how many metrics read it, its count per hour or per day, and its last 24 hours by application and by SDK. A name with no events in the window says `No events`, and adds that the other names may include it when they hold events.
- Both commands count the last 7 days, by the day, unless `--window` names `8h`, `24h` or `48h`, counted by the hour, or `30d`, counted by the day, and count the events reported through client and server SDK keys unless `--sdk-key-kind` names `client` or `server`. Days start at midnight UTC and every time is in UTC. `--json` prints the Admin API's response as received. They need `projects:read`, `environments:read` and `metrics:read`, make three Admin API requests, and never show the events themselves.

## [0.27.0] - 2026-11-24

### Changed

- When the Admin API refuses a request because a request rate limit was reached, every command waits the seconds the API names in `Retry-After`, which run until the current minute ends, and sends the request again, up to three times for each request. Before each wait it writes a line such as `The Admin API's request rate limit was reached. Waiting 23 seconds before trying again.` to stderr, so `--json` output is unchanged. When the request is still refused after the third wait, the command exits with 2 with `ConfigDirector kept refusing the request after three waits.` and the API's message. Earlier versions exited with 2 at once, with an error that named the status 429. An answer whose `Retry-After` is missing or outside 1 to 60 seconds is not waited on: the command exits with 2 at once, with the API's message.

## [0.26.0] - 2026-11-22

### Added

- `configdirector api-token get` shows the token's kind on a line after its name: `Kind: user API token` or `Kind: organization API token`. With `--json` it still prints the Admin API's response as received, which carries `kind`.
- `configdirector login --json` carries the token's `kind`, `user` or `organization`.

### Changed

- `configdirector login` names the token's kind when it signs in, as in `Signed in to Acme with an organization API token.`, before saying where the CLI sign-in is saved.

## [0.25.0] - 2026-11-18

### Added

- `configdirector scan` and `validate` read Ruby code. They find the configs read through the Ruby server SDK, such as `client.get_value("new-checkout", false)`, `evaluate` and `watch`, with or without parentheses, the keys its test client sets with `create_test_client`, `set_value`, `remove_value` and `replace_values`, whose values may leave out their braces, and the configs read through the OpenFeature Ruby SDK, such as `fetch_boolean_value(flag_key: "new-checkout", default_value: false)`. So `validate` now fails on a wrong key in Ruby code, and on a literal in-code default value of the wrong type. A key written as a Symbol, such as `:new_checkout` or `new_checkout: true` in a values hash, is read as the key it names. A key held in a constant, such as `NEW_CHECKOUT = "new-checkout".freeze` read as `Flags::NEW_CHECKOUT` or `::Flags::NEW_CHECKOUT`, is resolved to its key, and a key passed as `flag_key:` with its value left out is listed as a dynamic reference. A Ruby file counts when it requires the SDK or names it, as in `ConfigDirector::Context.new`; when a file it requires with `require_relative` does; or when it uses a class or module of your own whose file does, named after it in snake case, such as `feature_flags.rb` for `FeatureFlags`, under the nearest directory that holds a `Gemfile`; a constant such as `ENV` is not a class, so `env.rb` is not looked for. That is how a Rails controller, which requires nothing, is found; a file that reaches the client only through `Rails.configuration` or a global variable is not scanned. Calls inside `#` comments, `=begin` blocks, heredocs and `%q` literals are not reported. The scan output schema lists the `ruby` and `openfeature-ruby` SDK families and the `ruby` snippet language.
- `configdirector scan` and `validate` read PHP code. They find the configs read through the PHP server SDK, such as `$client->getValue('new-checkout', false)`, `evaluate` and `watch`, the keys its test client sets with `createTestClient`, `setValue`, `removeValue` and `replaceValues`, and the configs read through the OpenFeature PHP SDK, such as `getBooleanValue`, with positional or named arguments. So `validate` now fails on a wrong key in PHP code, and on a literal in-code default value of the wrong type. A key held in a class constant or a backed enum case, read as `Flags::NEW_CHECKOUT`, `\App\Flags::NEW_CHECKOUT` or `Flag::NewCheckout->value`, is resolved to its key. A PHP file counts when a `use` statement names the SDK, such as `use ConfigDirector\ConfigDirectorClient;` in a controller that receives the client; a file that gets the client only from a file it includes or from a class of yours is not scanned. Calls inside `//` and `#` comments, heredocs and nowdocs are not reported, and an attribute such as `#[Route('/checkout')]` is read as code. The scan output schema lists the `php` and `openfeature-php` SDK families and the `php` snippet language.
- `configdirector api-token get` shows the token's project access on a line after its permissions: `Project access: all projects`, or `Project access: selected projects (<id>, <id>)` with the ids of its selected projects that still exist, and `(none)` when every one was deleted. `projects list` shows their slugs. It still makes one request and works with any valid token, and `--json` already printed the Admin API's `projectAccess`.
- `configdirector login` adds `The token reaches only its selected projects, which configdirector projects list shows.` for a token limited to selected projects, and its `--json` output carries the token's `projectAccess`.

### Changed

- When a token limited to selected projects reaches no project with the slug given by `--project`, `CONFIGDIRECTOR_PROJECT`, `configdirector.json`, `configs copy --to` or `init`, the CLI says the project may be outside its project access: `No project the API token can reach has the slug "<slug>". The token is limited to selected projects, so the project may be outside its project access.` When `init` searched several CLI sign-ins, it adds the second sentence if any of their tokens is limited to selected projects. A token with all projects gets the same messages as before. To tell the two apart, the CLI asks the Admin API about the token after a slug matches nothing, which costs one more request, and with `init` up to one more per CLI sign-in it searched; a command that finds its project makes none.

## [0.24.0] - 2026-11-14

### Added

- `configdirector metrics create` creates a ratio, a funnel or a retention metric with `--ratio <file>`, `--funnel <file>` or `--retention <file>`, or `-` to read from stdin: a JSON file holding the definition as `metrics get --json` prints the field of the same name, such as `{"eventName": "app_opened", "firstDay": 7, "lastDay": 13}` for coming back in the second week. The CLI sends the metric's one kind for you. A metric keeps its definition for its whole life, and a run counts a ratio, funnel or retention metric from the moment it is attached to the experiment. `--help` gives an example of each.
- `configdirector metrics list` shows each metric's ID in a last column, `ID`, which `metrics get`, `metrics update` and `metrics delete` take with `--id`.

### Changed

- `configdirector metrics list`, `metrics get`, `metrics create`, `metrics update`, `metrics delete` and `configs runs` name a ratio, a funnel or a retention metric kind first, as in `Ratio: order_completed value ÷ order_completed events`, `Funnel: cart_viewed → checkout_started → checkout_completed` and `Retention: app_opened · days 7 to 13`.
- `configdirector configs runs` shows each variation's ratio beside its numerator and denominator totals, and says when a variation has nothing in its denominator yet; each variation's share of a funnel beside how many contexts reached each step; and for a retention metric, how many contexts have had their days so far, with a line in place of the numbers until the first have, saying when that is, and on an ended run how many contexts it measured and how many it never will. For a retention primary, `How long to run` says every number of days includes the wait for the last contexts exposed to be measured. Events that a ratio, a funnel or a retention metric counts are no longer listed as events with no metric.
- `configdirector metrics get`, `metrics update` and `metrics delete` add, when no metric of one event name has the event name you give, that a ratio, funnel or retention metric is named by its ID, which `metrics list` shows. `metrics update --kind` refuses a ratio, funnel or retention metric, which reports its one kind alone, and `metrics delete --json` prints `deletedEventName` as `null` for one.
- `configdirector metrics create` needs one of `--event-name`, `--ratio`, `--funnel` and `--retention`, and takes `--kind`, `--filter` and `--value-field` only with `--event-name`, where `--kind` stays required.

### Fixed

- `configdirector metrics list` reads a project that holds a ratio, a funnel or a retention metric, which has no event name of its own, `metrics get`, `metrics update` and `metrics delete` read one named with `--id`, and `configs runs` reads the runs of an experiment that measures one. Versions before 0.24.0 fail on all of these, so upgrade every CLI used with a project that has such a metric.
- `configdirector scan` and `validate` find configs read through `evaluate` in Python, Java, .NET, Go and Swift code, `EvaluateJson<T>` in .NET included, as they already did in JavaScript, Flutter and Android code. A call such as `client.evaluate("checkout-banner", False)` is reported with its in-code default value when the call writes it as a literal, so `validate` fails on a wrong key there too, and on a literal in-code default value of the wrong type. Earlier versions left a config read only through `evaluate` out of the scan: `validate` did not check its key, and an uploaded scan showed no code reference for it.

## [0.23.0] - 2026-11-12

### Added

- `configdirector metrics create` takes `--filter <file>`, or `--filter -` for stdin, a JSON file holding the conditions on an event's details that the event must match to count for the metric, such as only the checkouts on the Team plan, in the shape `metrics get --json` prints a metric's `filter` in. It also takes `--value-field <pointer>`, the field of the event's details whose number value per context sums in place of the event's value, with `--kind value-per-context`. A metric keeps both for its whole life, and a run counts it from the moment it is attached to the experiment.
- `configdirector metrics get`, `metrics update` and `metrics delete` take `--id <metric id>` in place of the event name, to name one of several metrics with the same event name.

### Changed

- `configdirector metrics get`, `metrics update` and `metrics delete` change nothing when several metrics have the event name you give: they list the metrics with their IDs and exit with 2. Earlier versions act on the first metric ConfigDirector lists for the event name, so once a project has several metrics on one event name, their `metrics update` and `metrics delete` can change or delete another metric than the one you mean. Upgrade every CLI that changes metrics before you create a second metric on an event name.
- `configdirector metrics list`, `metrics get`, `metrics create`, `metrics update`, `metrics delete` and `configs runs` name a metric by its event name, then its filter's conditions, then its value field, as in `checkout_completed · /plan is one of [team] · value from /items`. The first column of `metrics list` is headed `METRIC`.
- `configdirector configs runs` says since when a run counted a metric with a filter or a value field that was attached to the experiment while the run was going, under each of the metric's kinds, and that events reported before then are not in its numbers. For such a metric that was not attached while the run was open, it says the run did not count it and shows no numbers. `--json` prints the Admin API's response as received, as before.
- `configdirector metrics delete --json` prints the deleted metric's `deletedMetricId` beside its `deletedEventName`.

## [0.22.0] - 2026-11-11

### Added

- `configdirector configs runs` shows how long a run in progress needs, under each rollout's primary metric results once its variations can be compared. For a real lift of 2%, 5%, 10%, 20% and 50% on the primary metric, in its better direction, it gives the exposures so far against those needed before a variation with that lift has a good chance of reading likely better, and about how many days remain at the pace of new exposures since the time it names. A lift the rollout has enough exposures for says so, more than 365 days reads as more than a year, and when no new contexts were exposed since that time, it says the days cannot be estimated and gives the exposures alone. It also says that a row's lift is one a variation might really have, not the lift measured so far, and that whatever the estimate says, a run should cover at least one full week. The estimate doesn't show while the control's numbers give nothing to estimate from, as when none of its contexts has sent the event yet. `--json` prints the Admin API's response as received, as before.

## [0.21.0] - 2026-11-10

### Added

- `configdirector metrics list` lists the project's metrics, each an event name your application sends with `track`, with the kinds it reports, its direction and how many experiments use it, and `configdirector metrics get <event name>` shows one metric with each experiment that uses it, its role there, and the environments where a run is in progress. `configdirector metrics create --event-name <event name> --kind <kind> --direction <direction>`, with `--kind` repeatable and an optional `--description`, creates a metric; `configdirector metrics update <event name>` changes its kinds, direction or description; and `configdirector metrics delete <event name>` deletes it and detaches it from its experiments. They exit with 2, listing the experiments, when ConfigDirector refuses to remove a kind an experiment's primary metric decides on, or to delete a metric an experiment with a run in progress uses. `--json` prints the Admin API's response as received, `metrics get --json` the metric as the Admin API listed it for its event name, and `metrics delete --json` `{ "deletedEventName": ... }`.
- `configdirector configs runs` shows the results of the metrics an experiment measures under each rollout: per metric kind, each variation's value against the control, with the lift and the range it is likely in, the chance to beat control, the chance to be best with three or more variations, and the verdict, likely better, likely worse or no clear difference. It says when a rollout needs more exposures before the variations can be compared and how many contexts were exposed to more than one variation, that results can be up to 25 minutes behind on a running run, and when an ended run's final results were taken. Each run also shows its hypothesis and the note it ended with, and lists the events sent with `track` during the run that no metric measures. `--json` prints the Admin API's response as received, as before.
- `configdirector configs ship` and `configs stop` take `--note <text>`, up to 1,000 characters on why, which the ended run keeps.
- `configdirector configs create` takes `--hypothesis <text>`, what an experiment is expected to do, which each of its runs keeps as it was when the run started.

### Changed

- `configdirector configs copy --help` lists the hypothesis among what a copy gets.

### Fixed

- `configdirector configs runs` describes the evaluations it leaves out of the exposures as coming from anonymous contexts: in a server SDK, a context without an identifier skips the split and is served the default targeting rule value, and any other anonymous context sees its share of the split without being stored. It said every such evaluation was served the default targeting rule value.

## [0.20.0] - 2026-11-06

### Changed

- `configdirector evaluate` says when a percentage rollout was skipped because the context has no identifier. The rule's line ends with `rollout skipped: the context has no identifier`, where it showed `not matched` with no reason, both for a percentage rule and for a conditional rule that serves a percentage rollout once its conditions matched. The rules after it show `not evaluated` and the context gets the default targeting rule value, as before. `--json` prints the Admin API's response as received, as before.

## [0.19.0] - 2026-11-04

### Added

- `configdirector configs runs <key> --environment <slug>` lists an experiment's runs in an environment, newest first: when each started and ended, how it ended, and, per rollout, how many distinct contexts each variation reached against the share configured when the run started, and whether the split matches those shares. `--json` prints the Admin API's response as received.
- `configdirector configs ship <key> --environment <slug> --variation <name or id>` serves one variation to everyone in the environment and ends its run: in one save of the targeting rules, the default targeting rule value becomes the variation's value, every percentage rollout is removed, including one a conditional rule serves, and a conditional rule serving a single value stays. `configdirector configs stop <key> --environment <slug>` ends the run without choosing a variation, keeping the default targeting rule value. Both print the rules they saved, ask for no confirmation and treat a live environment like any other. They exit with 2 when ConfigDirector refuses the change, such as a stop on a config that is not an experiment or with no percentage rollout saved in the environment, and `configs ship` exits with 2 listing the variations when `--variation` matches none, or several with the same name, and saying so when the config has no variations.

## [0.18.1] - 2026-11-03

### Fixed

- Commands no longer fail with `Could not reach the Admin API` when opening a connection takes longer than a quarter of a second, as it sometimes does on GitHub-hosted runners, which find the Admin API's IPv6 addresses but cannot reach them. Each of the Admin API's addresses now gets two seconds to connect before the CLI tries the next.
- When none of the Admin API's addresses can be reached, `Could not reach the Admin API` says why each one failed, where it showed empty brackets.
- Commands no longer fail the first time the network drops a connection to the Admin API. When a connection cannot be opened, the CLI tries again up to twice, half a second and then a second later. When the network breaks a connection after a request went out, it tries again only for requests that read, replace or delete; the others, such as `configs create`, still exit with 2, because ConfigDirector may already have received them.

## [0.18.0] - 2026-11-03

### Changed

- `configdirector configs get`, `evaluate` and `configs create` name an experiment's variations wherever they show one of its values, with the value after the name, as in `40% get control (Start free trial), 60% get treatment-a (Try it free for 14 days)` and `Default targeting rule: control (Start free trial)`. `evaluate` names the variation it served too, as in `treatment-a (Try it free for 14 days), served by rule 2`. A variation without a name, and a config without variations, show the value alone, as before. `--json` prints the Admin API's response as received, which now carries the id of each value's variation.

## [0.17.0] - 2026-11-01

### Added

- `configdirector configs copy <key> --key <new key>` copies a config under a new key, in its project or, with `--to <project slug>`, in another project of the organization. The copy gets the config's settings and tags, and every environment's targeting rules and default targeting rule value, and starts as a new config with no old keys. In another project, environments are matched by slug, tags by name and segments by key, and `--environment <destination slug>=<source slug>`, repeatable, names the environment to copy from for an environment there with no environment of its slug in the config's project. The command prints the plan: each environment with the environment its rules come from, how many rules were copied and each rule dropped because the other project has no segment with its key, the environments it skipped, and the tags matched, created and skipped. `--dry-run` prints the plan without creating anything, and `--json` prints the Admin API's response as received. A dropped rule is not a failure: the command exits with 0, and with 2 when ConfigDirector refuses the copy, for example because the key is already in use or an environment has nothing to copy from.

## [0.16.0] - 2026-10-30

### Changed

- `configdirector configs create` no longer needs `--lifetime` for a feature flag, kill switch or experiment, since the role decides their lifetime: a feature flag and an experiment are always temporary, and a kill switch is always permanent. Without `--lifetime`, ConfigDirector stores the role's lifetime and the command prints it, as in `Created new-checkout in web-app: boolean, flag, temporary, client and server SDKs.` `--role config` still needs `--lifetime`, and exits with 2 before anything is sent without it. A `--lifetime` the role does not have, such as `--role kill-switch --lifetime temporary`, exits with 2 before anything is sent and says `A kill switch is always permanent.` Commands that give the role's own lifetime keep working.

### Fixed

- When no config, segment, tag or scanned repository has the key or name you gave, `configdirector configs get`, `configs activity`, `configs archive`, `targeting-rules set`, `segments get`, `segments update`, `segments delete`, `repositories remove` and `--tag` say so in their own words again, such as `No config in web-app has the key "new-chekout".` Now that ConfigDirector explains in its answer what is missing, earlier versions printed `The Admin API could not evaluate the config:` followed by that explanation, or `HTTP 404`. Every other command, `evaluate` included, prints ConfigDirector's explanation when something it needs is missing, where it printed `HTTP 404`.

## [0.15.0] - 2026-10-28

### Added

- `--no-headers` on `configdirector projects list`, `environments list`, `configs list`, `configs activity`, `segments list` and `repositories list` leaves out the header row and prints the lines alone, as earlier versions did. A script that reads these lines can add `--no-headers`, or read `--json`, which has not changed.

### Changed

- `configdirector projects list`, `environments list`, `configs list`, `configs activity`, `segments list` and `repositories list` print a header row that names their columns, such as `KEY   TYPE   ROLE   LIFETIME   STATE` above the configs. The columns line up under it, so a header longer than every value in its column widens that column. An empty list still prints only its sentence, such as `No configs found in web-app.`

## [0.14.0] - 2026-10-27

### Added

- `configdirector scan` and `validate` find configs read through `evaluate`, which the JavaScript SDKs added in `@configdirector/client-sdk`, `react-web-sdk`, `vue-sdk` and `react-native-sdk` 1.10.0, `server-sdk` 1.12.0, and `nextjs-sdk` and `nuxt-sdk` 1.13.0. A call such as `client.evaluate("new-checkout", false)` is reported and checked as `client.getValue("new-checkout", false)` is, with its in-code default value, so `validate` fails on a wrong key or type there too.

## [0.13.0] - 2026-10-27

### Added

- `configdirector configs create --new-tag <name>`, repeatable, creates a tag with that name in the project's tag catalog and assigns it to the new config, so a token with `configs:create` and `tags:create` can create a config with tags the project does not have yet. `--tag <name>` still only finds tags the project already has, so a misspelled `--tag` never creates a tag, and the two can be given together. Every `--tag` name is looked up before any tag is created. A `--new-tag` name given twice, a name given with both options, or more than 20 tags in all exits with 2 before anything is sent. A `--new-tag` name a tag already has exits with 2, creates no config, and says to use `--tag` for it. When a later step fails, for example because the key is taken, the command names the tags it created, which stay in the project's tag catalog, so you can pass them with `--tag` next time.
- `brew install ConfigDirector/tap/configdirector` installs the CLI with Homebrew, which takes care of Node.js. The Homebrew formula is updated with every npm release, so `brew upgrade configdirector` gets the newest one.

### Fixed

- `configdirector scan` finds configs read in Nuxt server code through `useConfigDirectorServerClient()`, the name `@configdirector/nuxt-sdk` uses from 1.11.0. Server code that calls `useConfigDirectorClient()`, as it did with 1.10.0 and earlier, is still found.

## [0.12.0] - 2026-10-19

### Added

- `configdirector segments create --segment <file>` creates a segment from a JSON file, or from stdin with `--segment -`. The file holds the segment's `key`, `name` and condition `groups`, exactly as the Admin API takes them, so you can save a segment with `segments get --json`, edit it and send it. `overrides` is optional and gives an environment condition groups of its own, keyed by the environment's ID, which `environments list --json` prints. A condition without an `id`, in the groups or in an override, gets a new one, and the IDs given are kept. The CLI checks only that the file holds a JSON object: ConfigDirector checks the segment, and when it refuses it, for example because another segment has its key, the command exits with 2 and lists its reasons. It prints `Created segment beta-testers in web-app.`, then the segment as `segments get` shows it, and `--json` prints the segment as the Admin API returned it. It needs `projects:read` and `segments:create`.
- `configdirector segments update <key> --segment <file>` replaces the key, the name and the condition groups of the segment the key names with those of the file, so a different `key` renames it, and the segment keeps its own ID whatever `id` the file holds. Without `overrides` in the file, the environment overrides stay as they are; `"overrides": {}` removes them all, and a map leaves exactly those environments overridden. It prints `Updated segment beta-testers in web-app.`, then the segment, and exits with 2 when no segment in the project has the key. It needs `projects:read`, `segments:read` and `segments:update`.
- `configdirector segments delete <key>` deletes a segment and its environment overrides with no confirmation, prints `Deleted segment beta-testers from web-app.`, and `--json` prints `{ "deletedSegmentKey": "beta-testers" }` with the key as given, as the MCP server's `delete_segment` tool does. While the targeting rules of a config use the segment, it is not deleted: the command exits with 2 and lists each config with the environments whose rules use it. It exits with 2 when no segment in the project has the key, and needs `projects:read` and `segments:delete`.
- With `environments:read`, the three commands name environments by their slug, and without it, by their ID. The changes show in the audit log with the source CLI. `segments create`, `update` and `delete` do what the MCP server's `create_segment`, `update_segment` and `delete_segment` tools do.

## [0.11.0] - 2026-10-19

### Changed

- The CLI is published under npm's `latest` tag, with no `-beta` in its version, so `npm install --global @configdirector/cli` and `npx @configdirector/cli` get the newest release. `@beta` stays on 0.10.0-beta.1, the last beta, so remove `@beta` from your install commands, scripts and CI to keep getting updates. Commands and output may still change before 1.0, and `--help` still ends by saying so, without the word beta.

### Fixed

- When your project's `.npmrc` sets `min-release-age`, `npx @configdirector/cli` runs the newest release that is old enough. With `@beta`, npm refused to install anything until the newest beta was that old.

## [0.10.0-beta.1] - 2026-10-19

### Added

- The CLI keeps one sign-in per organization, so you can work for two organizations from one machine. `configdirector login` asks ConfigDirector which organization the pasted token belongs to and saves the token as the sign-in for that organization, with the organization's id and name, in `sign-ins.json` in the same directory `config.json` was in, readable only by your user. Signing in again with a token of the same organization replaces that sign-in; a token of another organization adds one. A token without `projects:read` is refused and nothing is saved. `--json` prints the file and the organization's id and name.
- `configdirector.json` holds `organization`, the id of the project's organization, which `init` now writes after `project`. A command in that directory uses the sign-in for that organization, and exits with 2 before changing anything when the token it was given, such as a `CONFIGDIRECTOR_TOKEN` set for an MCP server, belongs to another organization that has a project with the same slug. A file without `organization` is not checked, so a file from an earlier version works as before.
- `--organization <name or id>` and `CONFIGDIRECTOR_ORGANIZATION` pick the sign-in to use, by the organization's saved name, matched whatever its case, or its id, ahead of `organization` in `configdirector.json`. Giving either together with `--token` or `CONFIGDIRECTOR_TOKEN`, or to `login`, exits with 2. Without them and without `organization` in the file, the only sign-in is used, and two or more sign-ins exit with 2 naming them.
- `init` looks for the project through every sign-in, or through the sign-in `--organization` names, or through `--token` or `CONFIGDIRECTOR_TOKEN` alone. A slug that two organizations have exits with 2 naming them and asking for `--organization`; a slug none has exits with 2 naming the organizations searched. On an existing `configdirector.json` without `organization`, `init` adds it, taking the project from the file and keeping every other field; a `--project` other than the file's exits with 2, and a file that already has `organization` is still refused. `--json` adds `organizationId`.
- `configdirector logout` removes the sign-in the commands in the current directory would use, chosen as above, and says the token keeps working until it is revoked on the dashboard's API tokens page. It sends no request, so `CONFIGDIRECTOR_TOKEN` does not stop it; `--token` exits with 2. `--json` prints `{ "removedSignIn": { "organization": { "id": "...", "name": "..." } } }`.
- `configdirector api-token get` shows the token a command in the current directory would use: its organization's name and id, its name, its permissions, when it expires, and whether it came from `--token`, `CONFIGDIRECTOR_TOKEN` or a sign-in. It never shows the token itself. `--json` prints the Admin API's response as received. It needs a valid token with any permissions.

### Changed

- The first command that reads the sign-ins after the upgrade, `login` and `logout` included, moves the token saved by an earlier version in `config.json` into a sign-in, with one request to learn its organization, and deletes `config.json`. A token ConfigDirector no longer accepts is deleted without becoming a sign-in, with a line on stderr saying so; when the Admin API cannot be reached, `config.json` stays for the next run. A command whose token comes from `--token` or `CONFIGDIRECTOR_TOKEN` neither reads the sign-ins nor moves the token.
- `login --json` prints `signInsFile` in place of `tokenFile`, and `login` reads the token with `GET /api-token` rather than by listing the projects.
- `init` prints the project's organization, by its saved name or, with `--token` or `CONFIGDIRECTOR_TOKEN`, by its id.

## [0.9.0-beta.1] - 2026-10-18

### Added

- `configdirector scan --json` prints, and `scan --upload` sends, a snippet with each direct and indirect reference: its line and the 2 lines before and after it, so the dashboard can show the code around the reference. A snippet stops at the start and end of the file, leaves out line endings, and cuts a line longer than 250 characters to its first 250, listing it in `truncatedLines`. Dynamic references have no snippet, and the text output is unchanged. `schema/scan-output.schema.json` describes the `snippet` field.
- `--context-lines <number>` sets how many lines before and after each reference the snippet includes, from 0 to 5; `--context-lines 0` includes the reference line alone. `--no-snippets` sends no snippet. Giving both, or a `--context-lines` that is not a whole number from 0 to 5, exits with 2.
- When the project's Code snippets setting is off, `scan --upload` sends no snippets and ends with `Code snippets were not sent: this project does not store them.` `scan` without `--upload` still prints them with `--json`.

## [0.8.0-beta.1] - 2026-10-18

### Added

- `configdirector repositories list` lists the repositories whose scan was uploaded to the project, one per line, with the commit, when it was scanned in UTC, and how many references and dynamic references it holds, and ends with how many scanned repositories the project has out of the 50 it can hold, as in `web-app has 2 of the 50 scanned repositories a project can hold.` A repository uploaded without a commit shows `no commit`. With `--json`, it prints the Admin API's response as received. It needs `projects:read` and `code-references:read`.
- `configdirector repositories remove <name>` removes a scanned repository and all its references from the project, so a repository that was renamed or retired stops counting toward the 50, and the dashboard stops using its references to show where each config is read and which configs no repository reads. It asks for no confirmation and prints `Removed acme/storefront and its code references from web-app.`; `--json` prints `{ "removedRepository": "acme/storefront" }` with the name as given. When no scanned repository in the project has the name, it exits with 2 and lists the names the project has. It needs `projects:read` and `code-references:update`, and `code-references:read` to list the names. Removals do not appear in the audit log.

## [0.7.0-beta.1] - 2026-10-17

### Added

- `configdirector scan --upload` sends the scan to the project, so the dashboard can show where each config is read and which configs no repository reads. Each upload replaces all the references the project held for the repository. The CLI does not check which branch is checked out, so run it on pushes to the default branch, and keep `validate` for pull requests.
- The repository is named after the path of its git remote `origin`, without the host and `.git`, so `https://github.com/acme/shop.git`, `git@github.com:acme/shop.git` and `ssh://git@github.com/acme/shop.git` all upload to `acme/shop`. The upload also sends the remote's URL and the commit checked out, both read by running `git`; the user name and password of an `https` remote, such as the job token GitLab CI puts there, are removed first. `--repository <name>` names the repository yourself. Without it, `scan --upload` exits with 2 when `git` is not installed, when the directory is not in a git repository, or when that repository has no `origin` remote; with it, each of those cases uploads with no remote URL and no commit. A repository with no commit yet uploads with no commit.
- The upload holds the references and dynamic references `scan --json` prints, whatever `ignoreKeys` lists, except a reference to a key that cannot be a config key, which is left out and counted. The output is the scan's, then a line such as `Uploaded the scan of acme/shop at 4d40f50 to web-app: 12 references and 1 dynamic reference, with 0 left out for a key that cannot be a config key.` With `--json`, it prints the Admin API's response as received.
- A scan that finds no source file exits with 2 and uploads nothing, so a wrong path or `include` never empties the repository's references; a scan that reads files and finds no reference uploads an empty set. When the project already holds its maximum of scanned repositories, `scan --upload` exits with 2 and names `configdirector repositories remove`. It needs `projects:read`, `configs:read` and `code-references:update`.

## [0.6.0-beta.1] - 2026-10-17

### Added

- `configdirector configs archive <key>` archives a config: it is removed from the project and from what SDKs receive, so applications get their in-code default value for it. It can be restored from the dashboard for 30 days, and after that it is deleted for good. The key can be the config's current key or an old one.
- `configs archive` asks for no confirmation and does not check whether the code still reads the key, so run `configdirector scan` first. It prints `Archived new-checkout in web-app. It can be restored from the dashboard for 30 days.`, and `--json` prints `{ "archivedConfigKey": "new-checkout" }` with the key as given, as the MCP server's `archive_config` tool does. It exits with 2 when no config in the project has the key, which includes a config already archived. It needs `projects:read` and `configs:archive`. The change shows in the audit log with the source CLI.

## [0.5.0-beta.1] - 2026-10-17

### Added

- `configdirector targeting-rules set <key> --environment <slug> --rules <file>` replaces a config's targeting rules in one environment with the rules in a JSON file, or in stdin with `--rules -`. The file holds `defaultValue`, the default targeting rule value, and `rules`, exactly as the Admin API takes them, so you can take an environment's entry of `targets` from `configs get --json`, edit it and write it back. Every rule of the environment is replaced. A rule, condition or percentage without an `id` gets a new one, and the IDs given are kept. The CLI checks only that the file holds a JSON object: ConfigDirector checks the rules, and when it refuses them `set` exits with 2 and lists its reasons.
- `targeting-rules set` asks for no confirmation and treats a live environment like any other. It prints the key, the environment, the number of rules and the default targeting rule value it wrote. `--json` prints the request it sent, with the IDs it gave, since the Admin API answers with no body. It exits with 2 when no config in the project has the key, or when no environment has the slug, listing the project's environment slugs. It needs `projects:read`, `environments:read` and `config-targeting-rules:update`. The change shows in the audit log with the source CLI.
- `configdirector targeting-rules reference` prints the format targeting rules take: notes on how rules are evaluated, then the condition kinds, the attributes a condition can test, the context kind operators, the segment operators and the operators for each target type. `--json` prints the whole document as received, including the JSON Schema of the request `targeting-rules set` sends. It needs an API token, with any permissions, and no project. The notes are the ones the MCP server's `get_targeting_rules_reference` tool gives, so they name the MCP tools: `update_targeting_rules` is what `targeting-rules set` does, and `get_config` what `configs get` does.

## [0.4.0-beta.1] - 2026-10-17

### Added

- `configdirector configs create` creates a config from options that match the Admin API's fields one to one, with no guessing and no prompts. `--key`, `--type`, `--role`, `--lifetime` and `--default-value` are required; `--default-value` is the default targeting rule value every environment starts with, not the in-code default value. `--description`, `--client-only` or `--server-only` (client and server SDKs without either), `--tag <name>`, repeatable, naming an existing tag, and `--variation <name=value>`, repeatable, for an experiment, are optional.
- The values of `--default-value` and `--variation` are read in the config's type: `true` or `false`, a number, text, or JSON for a JSON config, with `@file` reading the JSON from a file. A value that does not fit the type is a usage error, and nothing is sent.
- Constraint options, each accepted only by its types: `--min` and `--max`, which a value may equal, for an integer, float or timespan; `--exclusive-min` and `--exclusive-max` for an integer or float; `--unit` and `--allow-fractions` for a timespan, which needs `--unit`, `--min` and `--max`; `--allowed-value`, repeatable, and `--enum-value-type string|number` (default `string`) for an enum; `--https-only` for a URL, without which any HTTP or HTTPS URL is accepted; and `--json-schema <file>` for a JSON config. An option of another type is a usage error naming the types it belongs to. A timespan without `--unit`, `--min` or `--max` is a usage error too. `configs create --help` lists them grouped by type.
- `configs create` prints the created config's key, type, role, lifetime and availability, and the default targeting rule value every environment starts with; `--json` prints the created config as received. When the project already has a config with the key, nothing is created: it prints that config's key, type, role, lifetime and lifecycle state and exits with 1, and `--json` prints that config as received. Any other refusal exits with 2 and lists the Admin API's reasons. It needs `projects:read`, `configs:create` and `configs:read`, and `tags:read` and `config-settings:update` for `--tag`. The config shows in the audit log with the source CLI.

## [0.3.0-beta.1] - 2026-10-17

### Added

- `configdirector projects list` lists your organization's projects with their slugs and names, whichever project `--project`, `CONFIGDIRECTOR_PROJECT` or `configdirector.json` selects.
- `configdirector environments list` lists the project's environments with their slugs and names, marking the live ones.
- `configdirector configs list` lists the project's configs with their type, role, lifetime and lifecycle state. `--tag <name>`, repeatable, lists the configs that have any of the tags, and a name no tag has exits with 2; it needs the `tags:read` permission. `--untagged` lists the configs without tags and cannot be combined with `--tag`. `--state <state>` lists the configs in one lifecycle state: `new`, `in-use`, `settled`, `archive-ready` or `stale`.
- `configdirector configs get <key>` shows a config's settings, including its type's constraints, then its targeting rules in every environment, written as `evaluate` writes them, with the default targeting rule value last. A segment condition names the segment, or shows its ID when the token lacks `segments:read`. An old key works, and the output says which key is current.
- `configdirector configs activity <key>` shows when SDKs last evaluated a config, one line per environment, SDK key kind, SDK name and SDK version, with the time in UTC.
- `configdirector segments list` lists the project's segments with how many configs use each, and `configdirector segments get <key>` shows a segment's condition groups and its environment overrides, naming each override's environment by its slug, or by its ID when the token lacks `environments:read`.
- With `--json`, each new command prints the Admin API's response as received, except `configs list --state`, which prints only the configs in that state. A key no config or segment has exits with 2. Every new command but `projects list` takes the project from `--project`, `CONFIGDIRECTOR_PROJECT` or `configdirector.json`, as `scan` does.
- `scan` finds the calls of a Kotlin, Java or C# file that reaches the client through a class of your own whose file imports the SDK, such as `Flags.client.getBoolean("new-checkout", false)` with an `object Flags` holding the client, in a file that never names the SDK. The class must be in a file named after it, such as `Flags.kt`, `Flags.java` or `Flags.cs`. Kotlin and Java find it through an import, a static import, a wildcard import, or in the file's own directory for a class of the same package; C# finds it anywhere in the project of the nearest `.csproj`, so a global using of the SDK's namespace works. Only that one class is read, not the classes it uses in turn, and a Kotlin client declared at the top level of a file is not followed. A call that only looks like an SDK call, such as Android's `SharedPreferences.getBoolean` or ASP.NET's `IConfiguration.GetValue`, is still not reported in a file that uses no such class.

## [0.2.0-beta.1] - 2026-10-17

### Added

- `configdirector evaluate <key> --environment <slug>` shows the value a context gets for a config in an environment, and why. It uses the evaluator the SDKs use, so the value is the one your application gets.
- `evaluate` prints the value and the rule that served it, or the default targeting rule. Then it lists each rule in order with what it tests and its outcome. A rule that did not match names the first condition that failed and the context's value for it, or the bucket a percentage rollout put the context in. A rule after the one that served the value is not evaluated, and a rule that could not be evaluated is shown as errored.
- An old key of a renamed config evaluates the config, and the output says which key is current. `--json` prints the Admin API's response as received. Nothing is recorded: an evaluation from the CLI is not SDK activity.
- `evaluate` takes the context one of three ways. `--context-kind` (default `user`), `--context-id`, `--context-name` and the repeatable `--context-trait name=value` give it option by option, and `name:=<json>` gives a trait a number, boolean, array or object value, as in `--context-trait beta:=true`. `--context-json '{...}'` or `--context-json @file` gives the whole context as a JSON object. `--saved-context <kind>:<identifier>` names a context ConfigDirector saved from SDK evaluations in that environment. Combining two of these ways is a usage error. With none, the config is evaluated for an empty context, as an SDK given none would.
- `evaluate` needs the `environments:read` permission as well as `projects:read` and `configs:read`, and `contexts:read` for `--saved-context`. It exits with 2 when no config in the project has the key, when no environment has the slug, listing the project's environment slugs, or when no saved context in the environment has the context kind and identifier. The project comes from `--project`, `CONFIGDIRECTOR_PROJECT` or `configdirector.json`, as for `scan`.

## [0.1.0-beta.2] - 2026-10-16

### Changed

- The package is published from the `Release` workflow through npm trusted publishing, so its npm page shows a provenance attestation linking it to the commit and the workflow run that built it.

## [0.1.0-beta.1] - 2026-10-16

### Added

- `configdirector login` asks for an API token, checks that it can list your projects, and saves it for later runs where only you can read it. The token is hidden while you paste it. `configdirector login --token <token>` saves a token without asking.
- `configdirector init --project <slug>` writes `configdirector.json`, linking the current directory to one of your projects. It never overwrites an existing file.
- Every command accepts `--token`, `--base-url`, `--project` and `--json`. The token comes from `--token`, then `CONFIGDIRECTOR_TOKEN`, then the token saved by `login`. `CONFIGDIRECTOR_BASE_URL` and `CONFIGDIRECTOR_PROJECT` stand in for the other two options, and an empty variable counts as unset.
- Exit code 0 means the command succeeded, 1 means `validate` found a problem, and 2 means the command could not run: a usage mistake, a rejected token, a suspended service or an unreachable API. Errors go to stderr, so with `--json` the JSON is all that reaches stdout.
- `configdirector scan [path]` lists every place your code reads a config key through a ConfigDirector SDK or OpenFeature provider, grouped by key, with the file, the line, the SDK and the call, and the in-code default value when the call passes a literal one. It covers every ConfigDirector SDK and OpenFeature provider, including their test clients and the Java SDK's `@*ConfigValue` test annotations. Calls whose key is not a string literal, such as a variable or a key built at runtime, are listed separately as dynamic references. A call is found when its file imports the SDK, or imports a file of the repository that does, one level deep (JavaScript and TypeScript, Python, Dart and Go), so the setup module the SDK docs create is enough; Nuxt's auto-imported composables need no import. A file that imports only a ConfigDirector OpenFeature provider, or a setup module that does, does not count as importing the SDK, so a call there that merely shares a name with an SDK call, such as `preferences.getBoolean("onboarding-done", false)`, is not reported. Nuxt calls in the `server` directory next to `nuxt.config` are reported as the Nuxt server SDK, and other Nuxt calls as the Nuxt client SDK.
- `scan` reads the current directory, or only `[path]`. It skips what `.gitignore` ignores, the `node_modules`, `vendor`, `build`, `dist` and `target` directories, binary files and files over 1 MB. `include` and `exclude` in `configdirector.json` narrow it further.
- `scan` uses the `project` in `configdirector.json` when neither `--project` nor `CONFIGDIRECTOR_PROJECT` is set.
- `scan --json` prints the references for scripts and CI. `schema/scan-output.schema.json` in the package is the JSON Schema of that output.
- `scan` resolves a call that passes a constant, such as `client.getValue(NEW_CHECKOUT, false)`, to the key the constant holds, when one assignment of a string to that name is found anywhere in the scanned code: `const`, Kotlin `val`, Swift `case`, Go, Python and C# constants, and properties of object literals, enums and maps read as `FLAGS.checkoutV2` or `Flag.newCheckout.rawValue`. The output shows the constant after the call. A name assigned two different strings, an alias of another constant and a key built at runtime stay dynamic references.
- `scan` finds the project's current and deprecated keys wherever they appear as a quoted string outside SDK calls, such as in a wrapper function, a key list or a test fixture, and lists each as an indirect reference under its key, marked as a test when the file is in a test directory or has a test name. `scan` now needs the `configs:read` permission to list the project's keys. The counts at the end of the output and `--json` carry a `kind`, `direct` or `indirect`, per reference.
- `scan` finds the calls of a file that imports the client through an `index` file or a barrel library that re-exports it, up to two re-export steps: `export … from` in JavaScript and TypeScript, `export` in Dart, and relative imports in a Python package's `__init__.py`. JavaScript and TypeScript imports through a path alias, such as `@/lib/config-director`, are followed too, using `paths` and `baseUrl` from the nearest `tsconfig.json` or `jsconfig.json`, the configs it extends, or the configs it references, as in Vite's templates. Nuxt's `~` and `@` aliases work once `nuxt prepare`, a dev run or a build has generated the `.nuxt` configs.
- Swift and Go files use what other files of their Swift target or Go package declare without importing them, so `scan` now finds the calls of a file that uses a client created in another file of the same target or package, as in the Swift SDK docs where `ContentView.swift` reads the `client` that `ConfigDirectorSetup.swift` creates. A Go package is the `.go` files of one directory with the same `package` name, so an external test package such as `package shop_test` counts only through its own imports. A Swift target is a directory under `Sources/` or `Tests/` of the nearest `Package.swift`, the directory holding the nearest Xcode project, or else the file's own directory. A call that only shares a name with an SDK call is still not reported when no file of its target or package imports the SDK; in a target that does, an unrelated `value(for:)` call such as `DateComponents.value(for: .day)` is listed as a dynamic reference, which `validate` ignores.
- `configdirector validate [path]` checks every config key your code reads through an SDK against the project's configs, and exits 1 when it finds a problem, so CI fails the build before a wrong key ships. It reports a key no config has, the old key of a renamed config with its current key, an in-code default value or typed getter of a type the SDKs do not serve the config as, a client SDK reading a server-only config or a server SDK reading a client-only one, and an in-code default value the enum does not allow. A timespan is served as a number, so it is read with a number, and an enum whose values are numbers can be read with a number too. The output groups the problems by kind with the file, the line and what is wrong; `--json` adds a `findings` array to the scan's JSON, described in `schema/scan-output.schema.json`. Keys listed in `ignoreKeys` in `configdirector.json` are not checked, test client calls are checked for unknown and deprecated keys only, and dynamic and indirect references never fail the check.
