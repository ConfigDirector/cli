# ConfigDirector CLI

`configdirector` is the command line tool for [ConfigDirector](https://www.configdirector.com), the managed configuration and feature flag service. Commands and output may change before 1.0. This release signs in to one or more organizations, links a repository to a project, lists where the repository's code reads config keys, checks those keys against the project's configs, shows the value a context gets for a config and why, reads a project's environments, configs, targeting rules, segments and metrics, counts the tracked events an environment received, creates and copies configs, replaces a config's targeting rules in an environment, lists an experiment's runs with their results and ships or stops them, archives configs, creates, updates and deletes segments and metrics, uploads the repository's code references to the project, and lists and removes the project's scanned repositories.

The [CLI page of the ConfigDirector docs](https://docs.configdirector.com/integrations/cli) covers the API token, CI setup for GitHub Actions and GitLab, and what each problem `validate` reports means for your build.

## Install

```bash
npm install --global @configdirector/cli
```

It needs Node.js 20 or later. If you installed `@configdirector/cli@beta` before 0.11.0, run this again: `@beta` stays on the last beta, 0.10.0-beta.1.

Or install it with Homebrew, which takes care of Node.js:

```bash
brew install ConfigDirector/tap/configdirector
```

The Homebrew formula is updated with every npm release, so `brew upgrade configdirector` gets the newest one.

## Sign in

Create a user API token in the ConfigDirector dashboard, then run:

```bash
configdirector login
```

The token is saved as your sign-in for its organization, where only you can read it. You keep one sign-in per organization: run `login` again with a token of another organization to add one, and `configdirector logout` removes the sign-in the commands in the current directory would use. `configdirector api-token get` shows which token a command there would use, with its organization, name, kind, permissions, project access and expiration. In CI, set `CONFIGDIRECTOR_TOKEN` to an organization API token instead, so the job keeps running when the member who generated the token changes role or leaves.

## Link a repository to a project

From the repository root:

```bash
configdirector init --project <project-slug>
```

This writes `configdirector.json` with the project's slug and the id of its organization. Commit it so every run and every CI job uses the same project. `init` looks for the project through each of your sign-ins, so with two organizations each repository links to its own, and a command in the repository uses that organization's sign-in. A token from another organization, such as a `CONFIGDIRECTOR_TOKEN` set for an MCP server, is refused there.

## Find where the code reads configs

From the repository root:

```bash
configdirector scan
```

`scan` lists every place where the code reads a config key through a ConfigDirector SDK or OpenFeature provider, grouped by key, with the file and line of each. Test client calls, such as `setValue` or Java's `@BooleanConfigValue`, are included and marked as tests. `configdirector scan src` scans only `src`.

A call that passes a constant instead of a string is reported under the constant's key when one assignment of a string to that name is found anywhere in the scanned code: `const NEW_CHECKOUT = "new-checkout"`, Kotlin `val`, Swift `case newCheckout = "new-checkout"`, Go `NewCheckout = "new-checkout"`, Python `NEW_CHECKOUT = "new-checkout"`, C# `const string`, PHP `const NEW_CHECKOUT = 'new-checkout'` in a class and `case NewCheckout = 'new-checkout'` in a backed enum, Ruby `NEW_CHECKOUT = "new-checkout"`, also written with `.freeze`, and properties such as `checkoutV2: "new-checkout"` in object literals, enums and maps. A dotted argument such as `FLAGS.checkoutV2` is looked up by its last name, and so is a PHP or Ruby argument such as `Flags::NEW_CHECKOUT`, PHP's `\App\Flags::NEW_CHECKOUT` or Ruby's `::Flags::NEW_CHECKOUT`. A Ruby Symbol, such as `:new_checkout` or `new_checkout: true` in a test client's values, is read as the key it names. An enum case read through Swift's `Flag.newCheckout.rawValue` or PHP's `Flag::NewCheckout->value` is looked up by the case's name. The output shows the constant after the call, as in `getValue(NEW_CHECKOUT)`. A name assigned two different strings, an alias of another constant, a key built at runtime or a key read from configuration cannot be resolved, so those calls are listed under their own heading as dynamic references: the scan cannot tell which config they read.

The scan also looks for the project's current and deprecated keys wherever they appear as a quoted string outside those calls, such as in a wrapper function, a key list or a test fixture, and reports each as an indirect reference under its key. An indirect reference in a test directory or a test-named file, such as `test/`, `spec/`, `checkout.test.ts`, `checkout_test.go`, `test_checkout.py`, `checkout_spec.rb` or `CheckoutTests.cs`, is marked as a test, whereas a direct reference is marked as a test only when the call is a test client call. The definition of a constant that an SDK call reads is not repeated as an indirect reference.

A call is found when its file imports the SDK, or imports a file of the repository that does, such as the setup module the SDK docs create. In Swift and Go, it is also found when another file of the same Swift target or Go package imports the SDK, since those files use each other's declarations without an import. In Kotlin, Java and C#, it is also found when the file uses a class of your own whose file imports the SDK, such as an `object Flags` or a static class that holds the client. In PHP, a file imports the SDK with a `use` statement that names one of its classes, such as `use ConfigDirector\ConfigDirectorClient;` in a controller that receives the client, and no other file is followed: a PHP file that gets the client only from a file it includes with `require`, or from a class of your own, is not scanned. In Ruby, a file uses the SDK when it requires it, as in `require "configdirector"`, or names it, as in `ConfigDirector::Context.new`, and uses OpenFeature when it requires `open_feature/sdk` or names `OpenFeature::SDK`. Since a Rails app loads its gems and its own classes without a `require`, a Ruby file also counts when it uses a class or module of your own whose file uses the SDK, such as `FeatureFlags.client` with `FeatureFlags` in `feature_flags.rb`. A Ruby file that reaches the client only through `Rails.configuration` or a global variable is not scanned. A Ruby call may leave out its parentheses, as in `client.get_value "new-checkout", false`: its arguments run to the end of the line, continue on the next line after a trailing comma, and stop at `do` or at a modifier such as `if`. A PHP or Ruby string written over several lines is read one line at a time, so a call that follows its closing quote on that last line is not found. A `getValue` from another library is not reported unless its file, its Swift target or Go package, or a class of your own that it uses imports one of those, so Android's `SharedPreferences.getBoolean` and ASP.NET's `IConfiguration.GetValue` are not reported next to a class that holds the client. Imports are followed one level deep: relative imports and path aliases in JavaScript and TypeScript, Python modules, Dart files including your own `package:` imports, Go packages of the same module, and the files Ruby's `require_relative` names. When the imported file does not import the SDK itself, the scan follows what it re-exports, up to two steps, so an `index` file or a barrel library in front of the setup module works: `export { client } from "./setup"` and `export * from "./setup"` in JavaScript and TypeScript, `export 'src/setup.dart';` in Dart, and relative imports such as `from .flags import client` in a Python package's `__init__.py`. A file that reaches the client through a second ordinary import, a re-export written as an import followed by a separate `export`, or a CommonJS `module.exports` is not scanned. A Go package is the `.go` files of one directory with the same `package` name, so an external test package such as `package shop_test` counts only through its own imports. A Swift target is found from the nearest `Package.swift` or Xcode project above the file: in a Swift package, each directory under `Sources/` or `Tests/` is a target; an Xcode project's directory is one target; with neither, the file's own directory is. A class of your own counts when its file is named after it, such as `Flags.kt`, `Flags.java`, `Flags.cs` or `flags.rb`, and only that class is read, not the classes it uses in turn. Kotlin and Java find it through the file's imports, including `import static` and wildcard imports, under the source directory its `package` points to, and among the files of its own directory, so a class of the same package in another source directory or module, such as a test in `src/test/java` using a class of `src/main/java`, is not followed. When the directory does not match the `package`, as when the directories leave out the common root package, the imports are not followed. C# finds it as a `.cs` file of that name anywhere in the project of the nearest `.csproj`, outside `bin`, `obj` and the directories the scan always skips, whatever brings the SDK's namespace in, a global using included. Ruby finds it as a `.rb` file named after it in snake case, `feature_flags.rb` for `FeatureFlags` and `api_flags.rb` for `APIFlags`, anywhere under the nearest directory above the file that holds a `Gemfile`, outside the directories the scan always skips; with no `Gemfile` above the file, no class is looked for. Only class and module names such as `FeatureFlags` are looked up, so a constant such as `ENV` or `NEW_CHECKOUT` does not make `env.rb` or `new_checkout.rb` count. A Kotlin client declared at the top level of a file, outside any object or class, is not followed. Nuxt's auto-imported composables need no import. A Kotlin or Java file belongs to the Android SDK when the nearest Gradle build file above it is an Android module, and to the Java server SDK otherwise. A Nuxt file belongs to the Nuxt server SDK when it is in the `server` directory next to the nearest `nuxt.config`, and to the Nuxt client SDK otherwise; a Next.js file belongs to the client or the server SDK by the entry point it imports.

A path alias such as `@/lib/config-director` is resolved the way TypeScript resolves it, from `compilerOptions.paths` and `baseUrl` in the nearest `tsconfig.json` above the importing file, or `jsconfig.json` when that directory has no `tsconfig.json`. Configs it extends with a relative path count, and when it declares no aliases of its own, the configs listed in its `references` are tried in order, as in Vite's templates. Nuxt's `~` and `@` aliases work once `nuxt prepare`, a dev run or a build has generated the `.nuxt` configs. Aliases set only in bundler configuration, such as `resolve.alias` in `vite.config.ts` or webpack, are not followed. These configs and the files they point to, like the other files of a Swift target or Go package and the Kotlin, Java, C# and Ruby classes a file uses, are read even when the scan would skip them, as long as they are under 1 MB; only C# classes in `bin` and `obj`, and C# and Ruby classes in the directories the scan always skips, are not looked for.

The scan skips what `.gitignore` ignores, the `node_modules`, `vendor`, `build`, `dist` and `target` directories, binary files and files over 1 MB. In `configdirector.json`, `include` limits the scan to the files matching its globs, and `exclude` skips the files matching its globs.

With `--json`, `scan` prints the references for scripts and CI; `schema/scan-output.schema.json` in the package describes that output. Each reference has a `kind`, `direct` or `indirect`, and a direct reference resolved from a constant carries the constant as `argument`.

Each direct and indirect reference in the JSON also carries a `snippet`: its line and the 2 lines before and after it, without line endings, with any line longer than 250 characters cut to its first 250. `--context-lines <number>` includes from 0 to 5 lines on each side, and `--no-snippets` leaves every snippet out; giving both exits with 2. Dynamic references have no snippet, and the text output shows none.

## Upload the scan to ConfigDirector

From the repository root, on the default branch:

```bash
configdirector scan --upload
```

`--upload` sends the scan to the project, so the dashboard can show where each config is read and which configs no repository reads. Each upload replaces all the references the project held for the repository. The CLI does not check which branch is checked out, so run it on pushes to the default branch, and keep `validate` for pull requests.

The repository is named after the path of its git remote `origin`, without the host and `.git`: `https://github.com/acme/shop.git`, `git@github.com:acme/shop.git` and `ssh://git@github.com/acme/shop.git` all upload to `acme/shop`, and a GitLab subgroup keeps its whole path, such as `group/subgroup/app`. The upload also sends the remote's URL, without the user name and password of an `https` remote, such as the job token GitLab CI puts there, and the commit checked out, both read by running `git`. `--repository <name>` names the repository yourself. Without it, `scan --upload` exits with 2 when `git` is not installed, when the directory is not in a git repository, or when that repository has no `origin` remote; with it, each of those cases uploads with no remote URL and no commit. A repository with no commit yet uploads with no commit.

The upload holds the references and dynamic references `scan --json` prints, whatever `ignoreKeys` lists, except a reference to a key that cannot be a config key, such as one shorter than 4 characters, which is left out and counted. The output is the scan's, then a line naming the repository, the commit, the project, how many references were sent and how many were left out. A scan that finds no source file exits with 2 and uploads nothing, so a wrong path or `include` never empties the repository's references; a scan that reads files and finds no reference uploads an empty set. With `--json`, it prints the Admin API's response as received.

Each direct and indirect reference is sent with its snippet, so the dashboard can show the code around it; `--no-snippets` sends no code, and `--context-lines` sets how many lines are sent. When the project's Code snippets setting is off, `scan --upload` sends no snippets and ends with `Code snippets were not sent: this project does not store them.`

A project holds at most 50 scanned repositories, and one upload holds at most 10,000 references, dynamic references included; going over either exits with 2. `scan --upload` needs `projects:read`, `configs:read` and `code-references:update`. Uploads do not appear in the audit log.

## List and remove scanned repositories

```bash
configdirector repositories list
```

`repositories list` lists the repositories whose scan was uploaded to the project, one per line under a header row, with the commit, when it was scanned in UTC, and how many references and dynamic references it holds, and ends with how many scanned repositories the project has out of the 50 it can hold:

```txt
REPOSITORY           COMMIT    SCANNED                REFERENCES      DYNAMIC REFERENCES
ConfigDirector/cli   4d40f50   2026-10-17 10:00 UTC   12 references   1 dynamic reference
acme/storefront      9f3e2a1   2026-10-16 09:12 UTC   1 reference     0 dynamic references

web-app has 2 of the 50 scanned repositories a project can hold.
```

A repository uploaded without a commit shows `no commit`, and `--no-headers` leaves out the header row. With `--json`, it prints the Admin API's response as received, which also holds each repository's remote URL and how many files its scan read. `repositories list` needs `projects:read` and `code-references:read`.

```bash
configdirector repositories remove acme/storefront
```

Nothing removes a scanned repository on its own: a repository that is renamed or retired keeps its last upload, keeps counting toward the 50, and the dashboard keeps using its references to show where each config is read and which configs no repository reads. `repositories remove <name>` removes the repository and all its references from the project, with no confirmation, and prints `Removed acme/storefront and its code references from web-app.` To rename a repository, remove the old name and upload under the new one; a removed repository that uploads again is added back. When no scanned repository in the project has the name, it exits with 2 and lists the names the project has. With `--json`, it prints `{ "removedRepository": "acme/storefront" }`, with the name as given.

`repositories remove` needs `projects:read` and `code-references:update`, and `code-references:read` to list the names when none matches. Removals do not appear in the audit log.

## Check the keys the code reads

From the repository root, or as a CI step:

```bash
configdirector validate
```

`validate` runs the same scan, then checks every config key the code reads through an SDK against the project's configs. It exits with 1 when it finds a problem, so the build fails before a wrong key ships:

- **Unknown key**: no config in the project has the key, as its current key or a deprecated one, so the SDK always returns the in-code default value. The key of an archived config is unknown too.
- **Deprecated key**: the config was renamed. The output names its current key.
- **Type mismatch**: the in-code default value, or a getter whose name fixes the type such as `getBoolean`, reads the config as a type the SDKs do not serve it as, so the SDK returns the in-code default value. A boolean reads a boolean config; an integer reads an integer, float or timespan config; a float reads a float or timespan config; a string reads a string, enum or URL config; an object or array reads a JSON config. A timespan is served as a number in its unit, so read it with a number, not a string such as `"30s"`. An enum whose values are numbers can also be read with a number.
- **Availability mismatch**: a client SDK reads a server-only config, or a server SDK reads a client-only config, so the SDK never receives it.
- **Enum value not allowed**: the in-code default value is not one of the enum's allowed values.

A test client call, such as `setValue` or `createTestClient`, is checked for unknown and deprecated keys only, since ConfigDirector never serves a test client. Dynamic and indirect references are listed by `scan` but never checked, and a config's lifecycle state is never a problem. To skip a key, such as one another project serves, list it in `ignoreKeys` in `configdirector.json`. `include` and `exclude` narrow the files checked as they do for `scan`.

The output lists the problems grouped by kind, with the file, the line, the key and what is wrong, such as the type a timespan is served as, then counts the references checked. With `--json`, `validate` prints the scan's JSON with a `findings` array; `schema/scan-output.schema.json` describes it.

## GitHub Action

The [ConfigDirector Code Scan](https://github.com/ConfigDirector/scan-code) action runs `validate` on pull requests, and `validate` then `scan --upload` on pushes to the default branch:

```yaml
- uses: ConfigDirector/scan-code@v1
  with:
    token: ${{ secrets.CONFIGDIRECTOR_TOKEN }}
```

Give it an organization API token, saved as the `CONFIGDIRECTOR_TOKEN` secret. Its README lists the inputs and the permissions the token needs for each step.

## See what a context gets for a config

```bash
configdirector evaluate new-checkout --environment production --context-id 123 --context-trait plan=pro
```

`evaluate` evaluates the environment's saved targeting rules for a context with the evaluator the SDKs use, so the value it shows is the one your application gets. It also shows the rule that served the value, and what each rule tests and what happened to it:

```txt
new-checkout in Production for user 123

true, served by rule 2

1. 50% get true                     not matched: bucket 71.3 is outside 0 to 50
2. plan is one of pro, team: true   matched
3. in segment Beta testers: true    not evaluated
Default targeting rule: false
```

A rule that did not match names the first condition that failed and the context's value for it, as in `plan is one of pro, team, but it is "free"`, or the bucket a percentage rollout put the context in. A context without an identifier gets no bucket: the first percentage rollout it reaches shows `rollout skipped: the context has no identifier`, and the context gets the default targeting rule value. A rule after the one that served the value, or after a skipped rollout, is not evaluated, and a rule that could not be evaluated is shown as errored. When the context fails one of the config's prerequisites, no rule is evaluated, and the output names that prerequisite, as in `false, the not-met value: the prerequisite new-checkout is not met`.

`--environment` takes the environment's slug and is required. Give the context one of three ways:

- `--context-kind` (default `user`), `--context-id`, `--context-name`, and `--context-trait name=value` for each trait. A trait's value is a string; write `name:=` followed by JSON for a number, boolean, array or object, as in `--context-trait beta:=true` or `--context-trait age:=30`. For nested traits, use `--context-json`.
- `--context-json '{"identifier": "123", "traits": {"plan": "pro"}}'`, or `--context-json @context.json` to read it from a file. The object takes `kind`, `identifier`, `name` and `traits`.
- `--saved-context user:123`, the context kind and identifier of a context ConfigDirector saved from SDK evaluations in that environment. It is evaluated with its stored name and traits.

Without any of them, the config is evaluated for an empty context, as an SDK given none would. A renamed config can be evaluated by an old key; the output then starts with a line naming the current key. With `--json`, `evaluate` prints the Admin API's response as received.

`evaluate` needs a token with `environments:read` as well as `projects:read` and `configs:read`, and `contexts:read` for `--saved-context`. Nothing is recorded: an evaluation from the CLI is not SDK activity.

## Browse the project

```bash
configdirector projects list
configdirector environments list
configdirector configs list [--tag <name>] [--untagged] [--state <state>]
configdirector configs get <key>
configdirector configs activity <key>
configdirector segments list
configdirector segments get <key>
configdirector metrics list
configdirector metrics get <event name>
configdirector metrics get --id <metric id>
```

`projects list` lists your organization's projects with their slugs and names, whichever project is selected. The other commands read the project from `--project`, `CONFIGDIRECTOR_PROJECT` or `configdirector.json`, as `scan` does:

- `environments list` lists the environments with their slugs and names, marking the live ones.
- `configs list` lists the configs with their type, role, lifetime and lifecycle state. `--tag <name>`, repeatable, lists the configs that have any of the tags; `--untagged` lists the configs without tags and cannot be combined with `--tag`; `--state` lists the configs in one lifecycle state: `new`, `in-use`, `settled`, `archive-ready` or `stale`. A tag name no tag has exits with 2.
- `configs get <key>` shows the config's settings, including its type's constraints, then each environment's targeting rules in order, written as `evaluate` writes them, with the default targeting rule value last. The prerequisites of an environment come before its rules, each with the prerequisite config's key and ID, then the not-met value. A config that is itself a prerequisite lists the configs that have it as one, with their environments. An old key works, and the output then starts with a line naming the current key.
- `configs activity <key>` shows when SDKs last evaluated the config, one line per environment, SDK key kind, SDK name and SDK version, with the time in UTC.
- `segments list` lists the segments with how many configs use each, and `segments get <key>` shows a segment's condition groups and its environment overrides.
- `metrics list` lists the metrics with their kinds, their direction, how many experiments use each, and their IDs, and `metrics get <event name>` shows a metric's kinds and direction, and each experiment that uses it, with its role and the environments of its runs in progress. Both name a metric of one event name by its event name, then its filter's conditions, then its value field, as in `checkout_completed · /plan is one of [team] · value from /items`, and a ratio, a funnel or a retention metric kind first, as in `Retention: app_opened · days 7 to 13`. An event name finds only a metric of one event name, so `metrics get --id <metric id>` shows a ratio, a funnel or a retention metric. When several metrics have the event name, `metrics get` lists them with their IDs and exits with 2, and `metrics get --id <metric id>` shows one of them.

```txt
new-checkout
  Description: Shows the new checkout flow
  Type: boolean
  Role: flag
  Lifetime: temporary
  Availability: client and server SDKs
  Lifecycle state: in-use
  Tags: checkout

test
  Default targeting rule: false

production (live)
  1. plan is one of pro, team: true
  2. 30% get true, 70% get false
  3. in segment Beta testers: true
  Default targeting rule: false
```

`express-pay`, which requires that `new-checkout` serves `true` in production, shows its prerequisite there:

```txt
production (live)
  Prerequisite: new-checkout (5d0e6c1a-9b7e-4f2a-8c3d-1e2f3a4b5c6d) is one of true
  Not-met value: false
  1. plan is one of team: true
  Default targeting rule: false
```

And `configs get new-checkout` then adds this after its settings:

```txt
  Prerequisite of 1 config:
    express-pay in production
```

On an experiment, each value comes after the name of its variation, as in `40% get control (Start free trial), 60% get treatment-a (Try it free for 14 days)`. `evaluate` names the variation it served the same way, as in `treatment-a (Try it free for 14 days), served by rule 2`, and `configs create` names the variation of the default targeting rule value it starts with.

`projects list`, `environments list`, `configs list`, `configs activity`, `segments list` and `metrics list` print a header row that names their columns above their lines, such as `KEY   TYPE   ROLE   LIFETIME   STATE` for `configs list`, and `--no-headers` leaves it out. An empty list prints only a sentence, such as `No configs found in web-app.`

With `--json`, each prints the Admin API's response as received, except `configs list --state`, which prints only the configs in that state, and `metrics get`, which prints the metric as the Admin API listed it for its event name, or returned it for its ID. A key no config or segment has, or an event name or ID no metric has, exits with 2.

`projects list` needs `projects:read`. The others need `projects:read` to find the project, and `environments list` needs `environments:read`, `configs list`, `configs get` and `configs activity` need `configs:read`, plus `tags:read` for `--tag`, `segments list` and `segments get` need `segments:read`, and `metrics list` and `metrics get` need `metrics:read`. Without `segments:read`, `configs get` shows a segment condition's segment ID instead of its name; without `environments:read`, `segments get` names an override's environment by its ID instead of its slug, and `metrics get` a run's environment.

## Create a config

```bash
configdirector configs create --key new-checkout --type boolean --role flag --default-value false
```

`configs create` creates a config from options that match the Admin API's fields one to one, with no guessing and no prompts:

```txt
Created new-checkout in web-app: boolean, flag, temporary, client and server SDKs.
Default targeting rule in every environment: false
```

- `--key`, `--type` (`boolean`, `string`, `integer`, `float`, `timespan`, `enum`, `url` or `json`), `--role` (`config`, `flag`, `kill-switch` or `experiment`) and `--default-value` are required. `--default-value` is the default targeting rule value every environment starts with, not the in-code default value an application passes to the SDK.
- `--lifetime` (`temporary` or `permanent`) is required for the `config` role. The role decides the lifetime of the others, so you can leave it out: a feature flag and an experiment are always temporary, and a kill switch is always permanent. A lifetime the role does not have is a usage error.
- `--description <text>`; `--client-only` or `--server-only`, without which client and server SDKs both receive the config; `--variation <name=value>`, repeatable, for an experiment's variations; and `--hypothesis <text>`, what an experiment is expected to do, which each of its runs keeps as it was when the run started.
- `--tag <name>`, repeatable, names a tag the project already has, and `--new-tag <name>`, repeatable, creates a tag with that name in the project's tag catalog. The config gets the tags of both, at most 20 in all. Every `--tag` name is looked up before any tag is created, so a misspelled `--tag` creates nothing; a name no tag has, a `--new-tag` name a tag already has, a `--new-tag` name given twice and a name given with both options exit with 2. When a later step fails, such as a key that is taken, the tags already created stay in the catalog, and the command names them so you can pass them with `--tag` next time.
- The values of `--default-value` and `--variation` are read in the config's type: `true` or `false`, a number for an integer, float or timespan, the text as written for a string, enum or URL, and JSON for a JSON config, with `@file` reading it from a file. A value that does not fit the type is a usage error.
- Constraints, each accepted only by its types: `--min` and `--max` (a value may equal them) for an integer, float or timespan; `--exclusive-min` and `--exclusive-max` for an integer or float; `--unit` (`milliseconds`, `seconds` or `minutes`) and `--allow-fractions` for a timespan, which needs `--unit`, `--min` and `--max`; `--allowed-value`, repeatable, and `--enum-value-type string|number` (default `string`) for an enum; `--https-only` for a URL, without which any HTTP or HTTPS URL is accepted; and `--json-schema <file>` for a JSON config. An option of another type is a usage error naming the types it belongs to. A timespan without `--unit`, `--min` or `--max` is a usage error too.

```bash
configdirector configs create --key checkout-timeout --type timespan --role config --lifetime permanent \
  --unit seconds --min 1 --max 120 --default-value 30 --server-only
```

When the project already has a config with the key, as its current key or an old one, nothing is created: the command prints that config's key, type, role, lifetime and lifecycle state, and exits with 1. When ConfigDirector refuses the config for another reason, it exits with 2 and lists the reasons. With `--json`, it prints the created config as received, or the existing config when the key is taken.

`configs create` needs `projects:read`, `configs:create`, and `configs:read` to show the config that already has the key; `--tag` also needs `tags:read`, and `--new-tag` needs `tags:create`. The config shows in the audit log with the source CLI.

## Copy a config

```bash
configdirector configs copy search-ranking --key search-ranking --to mobile-app --environment qa=staging
```

`configs copy` copies a config under the key `--key` gives, in its project or, with `--to <project slug>`, in another project of the organization, and prints the plan:

```txt
Copied search-ranking in web-app to search-ranking in mobile-app.
Environments:
  production (live)   from production   2 rules copied   rule 3 dropped: mobile-app has no segment beta-testers
  qa                  from staging      1 rule copied
Skipped source environments:
  test   mobile-app has no environment with this slug; create it there to copy its rules
Tags:
  search   matched
  growth   created
```

- The copy gets the config's role, lifetime, type, constraints, variations, SDK availability, description and tags, and every environment's targeting rules, prerequisites, not-met value and default targeting rule value. It starts as a new config, with no old keys, evaluations or code references, and shares nothing with the config it came from. An archived config cannot be copied.
- In another project, environments are matched by slug, tags by name, and segments and prerequisite configs by key. An environment there with no environment of the same slug in the config's project needs `--environment <destination slug>=<source slug>`, repeatable, to name the environment it copies from; `--environment` can also replace a slug match. A source environment with no environment of its slug there is skipped.
- A targeting rule that uses a segment the other project doesn't have is dropped, and the plan names it by its position and the segment's key. A tag the other project doesn't have is created when the token has `tags:create`, and skipped otherwise.
- A prerequisite is dropped when the other project has no config with the prerequisite config's key, or when the prerequisite could not be saved there, for example because that config has another type. The plan names the prerequisite config and the reason, and says when an environment has no prerequisites left, since its rules then apply to every context. Copy the prerequisite config first to keep the prerequisite.
- `--dry-run` prints the plan without creating anything, saying what would be copied, dropped, skipped and created.

The command exits with 0 when it copied the config or printed the plan, dropped rules and prerequisites included, and with 2 when ConfigDirector refuses the copy, for example because the key is in use or an environment has nothing to copy from, listing the reasons it gave. With `--json`, it prints the Admin API's response as received: the plan, and the created config with its targeting rules unless `--dry-run` was given.

`configs copy` needs `projects:read` and `configs:create`, and `tags:create` to create the tags another project doesn't have. The copy shows in the audit log with the source CLI.

## Change targeting rules

```bash
configdirector targeting-rules set new-checkout --environment production --rules rules.json
```

`targeting-rules set` replaces every targeting rule of the config in one environment with the rules in the file, or in stdin with `--rules -`:

```json
{
  "defaultValue": false,
  "rules": [
    {
      "type": "conditional",
      "order": 0,
      "conditions": [
        {
          "kind": "attribute",
          "attribute": "traits",
          "trait": "/plan",
          "operator": "is one of",
          "targetType": "text",
          "targetValues": ["pro", "team"]
        }
      ],
      "target": "value",
      "value": true
    }
  ]
}
```

- The file holds `defaultValue`, the default targeting rule value, and `rules`, exactly as the Admin API takes them. An environment's entry of `targets` in `configs get --json` has that shape, so you can edit it and write it back. Rules left out of the file are removed.
- `prerequisites` and `prerequisitesNotMetValue` hold the config's prerequisites in the environment and the not-met value, which a context that fails one is served. They are saved together with the rules, and a file without them removes the ones the config has. An entry of `targets` in `configs get --json` includes them, so editing its rules and writing it back keeps them.
- A rule, condition or percentage without an `id` gets a new one, and the IDs given are kept.
- The CLI checks only that the file holds a JSON object. ConfigDirector checks the rules and the prerequisites, and when it refuses them the command exits with 2 and lists its reasons.
- It asks for no confirmation and treats a live environment like any other. It prints what it wrote: `Replaced the targeting rules of new-checkout in production with 1 rule and the default targeting rule value false.` With `--json`, it prints the request it sent, with the IDs it gave.

A prerequisite names the other config by its ID, the `id` of `configs get new-checkout --json`:

```json
{
  "defaultValue": true,
  "rules": [],
  "prerequisites": [
    {
      "configId": "5d0e6c1a-9b7e-4f2a-8c3d-1e2f3a4b5c6d",
      "operator": "is one of",
      "targetValues": [true]
    }
  ],
  "prerequisitesNotMetValue": false
}
```

`targeting-rules reference` prints the format: notes on how rules are evaluated, the condition kinds, the attributes a condition can test, the operators for context kinds, segments and each target type, and the operators and config types of prerequisites. With `--json`, it prints the whole document as received, including the JSON Schema of the request `targeting-rules set` sends. Its notes name the MCP server's tools: `update_targeting_rules` is what `targeting-rules set` does, and `get_config` what `configs get` does.

`targeting-rules set` needs `projects:read`, `environments:read` and `config-targeting-rules:update`. `targeting-rules reference` needs only a valid token and no project.

## Experiment runs

```bash
configdirector configs runs checkout-cta-copy --environment production
configdirector configs ship checkout-cta-copy --environment production --variation treatment-a
configdirector configs stop checkout-cta-copy --environment production
```

A run is a period during which an experiment's targeting rules in one environment split traffic between its variations. `configs runs` lists the experiment's runs in an environment, newest first, with how many distinct contexts each variation reached, called exposures, against the share configured when the run started, and the results of the metrics the experiment measures:

```txt
Runs of checkout-cta-copy in production (live), newest first:

Running since 2026-11-03 12:00 UTC
  Hypothesis: Urgency copy raises checkout completion by 5%
  Rollout: everyone not caught by a rule above
    control (Start free trial)              412 exposures   configured 50%
    treatment-a (Try it free for 14 days)   398 exposures   configured 50%
    810 contexts exposed, 3201 evaluations. The split matches the configured shares.
    Primary metric: checkout_completed, conversion, higher is better
      control (Start free trial)              2.9%   control
      treatment-a (Try it free for 14 days)   3.5%   +19% (-43% to +154%)   69% chance to beat control   no clear difference
    How long to run, at the pace since 2026-11-04 00:00 UTC: about 98 new exposures a day
      For a real lift of +2%    810 of about 2,082,762 exposures   more than a year remaining
      For a real lift of +5%    810 of about 338,034 exposures     more than a year remaining
      For a real lift of +10%   810 of about 86,501 exposures      more than a year remaining
      For a real lift of +20%   810 of about 22,617 exposures      about 222 days remaining
      For a real lift of +50%   810 of about 4,089 exposures       about 34 days remaining
    A row's lift is one a variation might really have over the control, not the lift measured so far: the smaller it is, the longer the run.
    Whatever the estimate says, a run should cover at least one full week, so every day of the week is in the result.
    Guardrail: support_ticket_opened, count per context, lower is better
      control (Start free trial)              0.12   control
      treatment-a (Try it free for 14 days)   0.13   +8% (-10% to +29%)   22% chance to beat control   no clear difference
  Events with no metric: add_to_cart (340 contexts)
  Results can be up to 25 minutes behind.
```

Each kind a metric reports gets a line with the metric's role, its name, the kind and its direction, then one row per variation, the control first: its value, and for every other variation the lift against the control with the range it is likely in, the chance to beat control and the verdict, `likely better`, `likely worse` or `no clear difference`. With three or more variations, each row also shows the variation's chance to be best. Until every variation has enough exposures, the rollout says the run needs more exposures and shows the values alone. While a run is going, `How long to run` follows the primary metric's results: for a real lift of 2%, 5%, 10%, 20% and 50%, in the metric's better direction, the exposures so far against those needed before a variation with that lift has a good chance of reading likely better, and about how many days remain at the pace of new exposures since the time it names. An ended run's last line says when its final results were taken, once they are in. A run also shows its hypothesis and the note it ended with, and lists the events sent with `track` during the run that no metric measures.

A run counts a metric with a filter or a value field from the moment it is attached to the experiment. When that was during the run, a line under each of the metric's kinds says since when, and that events reported before then are not in its numbers. A ratio, a funnel and a retention metric are always counted from the moment they are attached. When the metric was not attached while the run was open, the run shows the metric's line and says it did not count it, with no numbers:

```txt
    Secondary metric: checkout_completed · /plan is one of [team], conversion, higher is better
      Counted since 2026-11-05 09:30 UTC, when this metric was attached to the experiment. Events reported before then are not in these numbers.
      control (Start free trial)              2.1%   control
      treatment-a (Try it free for 14 days)   3.0%   +43% (-5% to +110%)   91% chance to beat control   no clear difference
    Guardrail: checkout_completed · value from /refunded, lower is better
      This run did not count this metric: a metric with a filter or a value field is counted from the moment it is attached to an experiment, and this one was not attached while the run was open.
```

A ratio, a funnel or a retention metric reports one kind, so its line names it kind first and leaves the kind out after it. A ratio's rows show each variation's ratio beside its numerator and denominator totals, and a funnel's rows the share of exposed contexts that reached the last step beside how many reached each step. A retention metric counts a context only once its last day has ended: a line above its rows says over how many contexts it is measured so far, each row shows how many of the variation's measured contexts came back, and until the first context's last day has ended, the line says when that will be, in place of the numbers. For a retention primary, every number of days in `How long to run` includes the days the last contexts exposed wait to be measured.

```txt
    Primary metric: Ratio: order_completed value ÷ order_completed events, higher is better
      control (Start free trial)              37.42   4,976.86 ÷ 133   control
      treatment-a (Try it free for 14 days)   41.10   5,630.7 ÷ 137    +10% (-3% to +24%)   86% chance to beat control   no clear difference
    Guardrail: Retention: app_opened · days 7 to 13, higher is better
      Measured over the 412 contexts whose days 7 to 13 have passed. 61 more have been exposed and are measured once their day 13 ends.
      control (Start free trial)              41.3%   85 of 206 came back   control
      treatment-a (Try it free for 14 days)   39.8%   82 of 206 came back   -4% (-21% to +18%)   38% chance to beat control   no clear difference
```

- `configs ship` serves one variation to everyone in the environment and ends the run. `--variation` takes its name or its ID. The default targeting rule value becomes the variation's value, every percentage rollout is removed, including one a conditional rule serves, and a conditional rule serving a single value stays.
- `configs stop` ends the run without choosing a variation: every percentage rollout is removed, including one a conditional rule serves, and the default targeting rule value and any conditional rule serving a single value stay.

Both take `--note <text>`, up to 1,000 characters on why, which the ended run keeps. Both print the rules they saved, ask for no confirmation and treat a live environment like any other, so check the environment before you run them.

`configs ship` exits with 2 when `--variation` matches none of the experiment's variations, or several with the same name, and lists them with their IDs, and when the config has no variations, since only an experiment has them. `configs stop` exits with 2 when the config is not an experiment or the environment holds no percentage rollout. All three exit with 2 when no config has the key or no environment has the slug. With `--json`, they print the Admin API's response as received.

`configs runs` needs `projects:read`, `environments:read` and `configs:read`. `configs ship` also needs `config-targeting-rules:update`, and `configs stop` needs `projects:read`, `environments:read` and `config-targeting-rules:update`. Shipped and stopped runs show in the audit log with the source CLI.

## Change segments

```bash
configdirector segments create --segment beta-testers.json
configdirector segments update beta-testers --segment beta-testers.json
configdirector segments delete beta-testers
```

`segments create` creates a segment from the file, or from stdin with `--segment -`, and `segments update <key>` replaces the segment the key names with it:

```json
{
  "key": "beta-testers",
  "name": "Beta testers",
  "groups": [
    [
      {
        "kind": "attribute",
        "attribute": "traits",
        "trait": "/email",
        "operator": "ends with any of",
        "targetType": "text",
        "targetValues": ["@example.com"]
      }
    ]
  ],
  "overrides": {
    "7e6d5c4b-3a29-4810-8f7e-6d5c4b3a2918": [
      [
        {
          "kind": "attribute",
          "attribute": "traits",
          "trait": "/email",
          "operator": "ends with any of",
          "targetType": "text",
          "targetValues": ["@staff.example.com"]
        }
      ]
    ]
  }
}
```

- The file holds the segment's `key`, `name` and condition `groups`, exactly as the Admin API takes them. `overrides` is optional and gives an environment condition groups of its own, keyed by the environment's ID, which `environments list --json` prints. `segments get --json` prints a segment in this shape, so you can edit it and send it back; fields the Admin API does not take, such as `usages`, are ignored.
- A condition without an `id`, in the groups or in an override, gets a new one, and the IDs given are kept.
- `update` replaces the key, the name and the groups, so a different `key` renames the segment, and the segment keeps its own ID whatever `id` the file holds. Without `overrides` in the file, the environment overrides stay as they are; `"overrides": {}` removes them all, and a map leaves exactly those environments overridden.
- The CLI checks only that the file holds a JSON object. ConfigDirector checks the segment, and when it refuses it, for example because another segment has its key, the command exits with 2 and lists its reasons.
- It asks for no confirmation. It prints `Created segment beta-testers in web-app.` or `Updated segment beta-testers in web-app.`, then the segment as `segments get` shows it. With `--json`, it prints the segment as the Admin API returned it.

`segments delete <key>` deletes a segment and its environment overrides, with no confirmation, and prints `Deleted segment beta-testers from web-app.`; `--json` prints `{ "deletedSegmentKey": "beta-testers" }` with the key as given. While the targeting rules of a config use the segment, in any environment, it is not deleted: the command exits with 2 and lists each config with the environments whose rules use it, so you can remove those segment conditions with `targeting-rules set` first. A key no segment has exits with 2 for `update` and `delete`.

`segments create` needs `projects:read` and `segments:create`, `segments update` needs `projects:read`, `segments:read` and `segments:update`, and `segments delete` needs `projects:read` and `segments:delete`. Without `environments:read`, they name environments by ID instead of by slug. The change shows in the audit log with the source CLI.

## Change metrics

```bash
configdirector metrics create --event-name checkout_completed --kind conversion --kind value-per-context --direction higher-is-better
configdirector metrics create --event-name checkout_completed --filter team-plan.json --value-field /items --kind value-per-context --direction higher-is-better
configdirector metrics create --retention second-week.json --direction higher-is-better
configdirector metrics update checkout_completed --direction lower-is-better
configdirector metrics delete --id 4f5a6b7c-8d9e-4f0a-9b1c-3d4e5f6a7b8c
```

A metric is what an experiment measures, from the events the application sends with the SDK's `track` call: the numbers it reports and whether a higher or a lower number is better. A metric of one event name counts the events with that name, all of them or only those whose details match the metric's filter, and a project can have several metrics on one event name, told apart by their filter and value field. A ratio divides one total by another, a funnel gives the share of exposed contexts that reached the last of its steps, and a retention metric gives the share of contexts that sent an event between a first and a last day after their first exposure, among the contexts whose last day has ended. The commands name a metric of one event name by its event name, then its filter's conditions, then its value field, as in `checkout_completed · /plan is one of [team] · value from /items`, and a ratio, a funnel or a retention metric kind first, as in `Funnel: cart_viewed → checkout_started → checkout_completed`. Attaching metrics to an experiment happens on its Settings tab in the dashboard, or through the Admin API or the MCP server.

- `metrics create` needs one of `--event-name`, `--ratio`, `--funnel` and `--retention`, and `--direction`: `higher-is-better` or `lower-is-better`. `--description <text>` is optional. It prints `Created metric checkout_completed in web-app.`, then the metric as `metrics get` shows it.
- `--event-name`, exactly as the application passes it to `track`, makes a metric of one event name and needs `--kind`, repeatable: `conversion`, `count-per-context` or `value-per-context`. `--kind`, `--filter` and `--value-field` are taken only with it.
- `--ratio <file>`, `--funnel <file>` and `--retention <file>`, or `-` for stdin, take a JSON file holding the whole definition, in the shape `metrics get --json` prints the field of the same name in, and the metric reports that one kind. For coming back in the second week, `--retention` takes `{"eventName": "app_opened", "firstDay": 7, "lastDay": 13}`; `metrics create --help` gives an example of each.
- `metrics create --filter <file>`, or `--filter -` for stdin, counts only the events whose details match every condition in the file, 1 to 5 of them, in the shape `metrics get --json` prints a metric's `filter` in:

  ```json
  [{ "field": "/plan", "targetType": "text", "operator": "is one of", "targetValues": ["team"] }]
  ```

  `field` is a JSON pointer into the details the application sends with the event. A `text` condition takes `is one of` or `is NOT one of`; a `number` condition takes `=`, `!=`, `>`, `>=`, `<` or `<=`, with its number as text, such as `"2"`; and a `boolean` condition takes `equals`, with `"true"` or `"false"`. A condition means what it means in a targeting rule, so a field an event lacks reads as empty text, and `is NOT one of` and `!=` count an event without it.

- `metrics create --value-field <pointer>` sums the number at that field of the event's details for value per context, in place of the event's value, and needs `--kind value-per-context`.
- A metric keeps its definition for its whole life: its event name, filter and value field, or its ratio, funnel or retention. For another, create another metric. A run counts a metric with a filter or a value field, and every ratio, funnel and retention metric, from the moment it is attached to the experiment.
- `metrics update <event name>` changes what its options name: `--kind`, repeated, replaces the kinds, and `--direction` and `--description` replace theirs; `--description ""` removes the description. A metric keeps its definition, and a ratio, a funnel or a retention metric also keeps its one kind, so `--kind` exits with 2 for one. Removing a kind an experiment's primary metric decides on is refused, and the command exits with 2 listing those experiments.
- `metrics delete <event name>` deletes the metric and its trend in every environment, for good, and detaches it from the experiments that use it, and prints `Deleted metric checkout_completed from web-app.`; `--json` prints `{ "deletedMetricId": "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f", "deletedEventName": "checkout_completed" }`, with `null` as the event name of a ratio, a funnel or a retention metric. While an experiment that uses the metric has a run in progress, it is not deleted: the command exits with 2 and lists each experiment with the environments of its runs.

`metrics update` and `metrics delete` take the event name of a metric of one event name while only one metric has it, and `--id <metric id>` for a ratio, a funnel or a retention metric. When no metric of one event name has the event name, the error says a ratio, funnel or retention metric is named by its ID. When several metrics have it, they change nothing: they list the metrics with their IDs and exit with 2, and `--id <metric id>` names one of them:

```txt
Error: 2 metrics in web-app have the event name "checkout_completed". Name one with --id:
  1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f   checkout_completed
  4f5a6b7c-8d9e-4f0a-9b1c-3d4e5f6a7b8c   checkout_completed · /plan is one of [team]
```

Versions of the CLI before 0.24.0 fail `metrics list` in a project that has a ratio, a funnel or a retention metric, `metrics get`, `metrics update` and `metrics delete --id` on one, and `configs runs` on an experiment that measures one, so upgrade every CLI used with such a project.

Versions of the CLI before 0.23.0 act on the first metric ConfigDirector lists for an event name, so once a project has several metrics on one event name, their `metrics update` and `metrics delete` can change or delete another metric than the one you mean. Upgrade every CLI that changes metrics before you create a second metric on an event name.

None of them asks for confirmation. An event name or ID no metric has exits with 2 for `update` and `delete`, and so does a metric ConfigDirector refuses, such as one with the same definition as another. With `--json`, `create` and `update` print the metric as the Admin API returned it.

`metrics create` needs `projects:read` and `metrics:create`, `metrics update` needs `projects:read`, `metrics:read` and `metrics:update`, and `metrics delete` needs `projects:read`, `metrics:read` and `metrics:delete`. Without `environments:read`, `metrics update` and `metrics delete` name environments by ID instead of by slug. The change shows in the audit log with the source CLI.

## Count tracked events

```bash
configdirector tracked-events list --environment production
configdirector tracked-events get checkout_completed --environment production --window 24h
```

ConfigDirector counts the tracked events your applications send with the SDK's `track` call, per environment and outside any experiment. These commands read those counts, so you can check that an event arrives, how often and from which application, before a metric or an experiment relies on it. They never show the events themselves.

`tracked-events list` lists the event names the environment received, the most received first, with how many events arrived, how many of them carried a context, when the last one arrived, and how many metrics read each, left empty when none does:

```txt
NAME                  EVENTS   WITH A CONTEXT   LAST RECEIVED          METRICS
page_view            210,400          201,880   2026-12-04 21:58 UTC
add_to_cart           58,210           58,210   2026-12-04 21:58 UTC   1
checkout_completed    12,480           12,301   2026-12-04 21:55 UTC   2
signup_completed       2,310            2,310   2026-12-04 21:47 UTC
legacy_checkout           84               61   2026-11-28 09:12 UTC   1

The daily cap of tracked events from client SDK keys was reached on 2026-12-02 at 18:40 UTC.
Events reported after a cap is reached are dropped until that day ends in UTC, and are not counted here.
```

An environment counts its 500 most received event names one by one, and the events of every other name together: when those hold events, a line after the list says how many, as in `Other names, less received, are counted together: 1,204 events.` An environment that received nothing says so, and `--no-headers` leaves out the header row.

`tracked-events get <event name>` counts one event name, exactly as your application passes it to `track`: how many events arrived, how many carried a context and when the last one arrived, how many metrics read it, its count per day, or per hour for a window of 48 hours or less, and its last 24 hours by application and by SDK:

```txt
checkout_completed in production, last 7 days
12,480 events, 12,301 with a context, last received 2026-12-04 21:55 UTC
Read by 2 metrics

DAY          EVENTS
2026-11-28    1,702
2026-11-29    1,815
2026-11-30    1,640
2026-12-01    2,210
2026-12-02    2,034
2026-12-03    1,568
2026-12-04    1,511

By application, last 24 hours
storefront-web 4.2.1   1,320
ios-app 7.0.3            341
android-app 3.9.0        162

By SDK, last 24 hours
js-client 1.12.0   1,320
swift 1.12.0         341
android 1.11.0       162
```

A name with no events in the window prints `No events` in place of its counts, and adds that the other names may include it when they hold events. An application or SDK that reported no name shows as `Unknown`, and the events of the versions beyond the 10 most received add up as `Other versions`.

- `--environment <slug>` is required: the slug of the environment whose tracked events to count.
- `--window` counts the last `8h`, `24h` or `48h` by the hour, or the last `7d` or `30d` by the day. Without it, the last 7 days. Days start at midnight UTC, and every time is in UTC.
- `--sdk-key-kind` counts only the events reported through `client` or `server` SDK keys. Without it, or with `both`, it counts them all.

With `--json`, both print the Admin API's response as received, which gives the IDs of the metrics that read each name. Both need `projects:read`, `environments:read` and `metrics:read`, and exit with 2 when no environment of the project has the slug.

## See a metric's trend

```bash
configdirector metrics trend checkout_completed --environment production --days 7
configdirector metrics trend --id <metric id> --environment production --funnel-time-limit-days 3
```

A metric's trend is its numbers for each day in one environment, whether or not an experiment uses it, the numbers the metric's page in the dashboard charts. ConfigDirector keeps them for 13 months. A day runs from midnight to midnight UTC, and an event counts on the day ConfigDirector received it. `metrics trend` prints one line per day, oldest first:

```txt
checkout_completed in production, the last 7 days, in UTC days
Counted up to 2026-12-17 09:30 UTC.

DAY          CONTEXTS SEEN   CONVERSION   COUNT PER CONTEXT   VALUE PER CONTEXT   EVENTS       VALUE   CONTEXTS THAT REPORTED
2026-12-11           1,840        21.8%                0.33                9.75      611    18,330.5                      402
2026-12-12           1,512          21%                0.31                9.11      470      14,012                      318
2026-12-13           1,477        20.4%                0.30                8.86      452   13,210.25                      301
2026-12-14           1,925        22.9%                0.34               10.32      668      20,115                      441
2026-12-15           2,010        22.5%                0.34               10.29      701   21,007.75                      452
2026-12-16           1,988        21.9%                0.34               10.13      677      20,311                      436
2026-12-17             802        21.3%                0.31                9.39      255     7,647.5                      171
```

The contexts seen are the contexts an SDK evaluated a config for or reported a tracked event for in the environment that day, and the kinds the metric reports are taken over them. A metric of one event name shows only the kinds it reports, then its events, their value and the contexts that reported it. A ratio shows the ratio, then its numerator and its denominator. A funnel shows the share of the contexts that started it and reached the last step within the time limit, then those that started and those that finished, and says from which day contexts can still finish. A retention metric shows the share of the contexts first seen that day that came back on its days of retention, once those days have passed, then the contexts first seen and those that came back. A day without numbers to divide shows `-`. Today's numbers trail by up to about an hour, and the line after the first says when the trend is counted up to. A day that reached a daily cap of tracked events is named after the days. A new metric's trend is counted back over the 30 days before it was created, usually within an hour, and until then the command says so.

- `--environment <slug>` is required: the slug of the environment whose trend to show.
- Name the metric by its event name, or by its ID with `--id`, as for `metrics get`.
- `--days` shows the last 1 to 397 days up to today. Without it, the last 30 days.
- `--funnel-time-limit-days` gives a funnel's contexts from 1 to 30 days of 24 hours from the first step to reach the last. Without it, 7 days. ConfigDirector refuses it for any other metric.

With `--json`, it prints the Admin API's response as received. It needs `projects:read`, `environments:read` and `metrics:read`, and exits with 2 when no environment of the project has the slug.

## Archive a config

```bash
configdirector configs archive new-checkout
```

`configs archive` archives a config: it is removed from the project and from what SDKs receive, so applications get their in-code default value for it. It can be restored from the dashboard for 30 days, and after that it is deleted for good:

```txt
Archived new-checkout in web-app. It can be restored from the dashboard for 30 days.
```

It asks for no confirmation and does not check whether the code still reads the key, so run `configdirector scan` first. While another config has it as a prerequisite, in any environment, it is not archived: the command exits with 2 and lists each of those configs with the environments, so you can remove those prerequisites with `targeting-rules set` first. A renamed config can be archived by an old key. When no config in the project has the key, which includes a config already archived, it exits with 2. With `--json`, it prints `{ "archivedConfigKey": "new-checkout" }`, with the key as given.

`configs archive` needs `projects:read` and `configs:archive`. Without `environments:read`, it names environments by ID instead of by slug. The change shows in the audit log with the source CLI.

## Options

| Option                        | Environment variable          | Meaning                                                                                                                                                           |
| ----------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--token <token>`             | `CONFIGDIRECTOR_TOKEN`        | API token. Without either, the sign-in saved by `login` for the organization named below is used, or the only sign-in.                                            |
| `--organization <name or id>` | `CONFIGDIRECTOR_ORGANIZATION` | The organization whose sign-in to use, by its saved name or its id. Without either, the `organization` in `configdirector.json`. Cannot be combined with a token. |
| `--base-url <url>`            | `CONFIGDIRECTOR_BASE_URL`     | API host. Defaults to `https://api.configdirector.com`.                                                                                                           |
| `--project <slug>`            | `CONFIGDIRECTOR_PROJECT`      | Project slug. Without either, every command that reads a project uses the `project` in `configdirector.json`.                                                     |
| `--json`                      |                               | Print JSON on stdout. Errors always go to stderr.                                                                                                                 |

The command exits with 0 when it succeeds, 1 when `validate` found a problem or `configs create` found a config that already has the key, and 2 when it could not run: a usage mistake, a rejected token, a suspended service, an unreachable API, or something the command names that does not exist, such as a config key, an environment, a saved context, a segment key, a tag or a scanned repository. `segments delete` also exits with 2 when the targeting rules of a config use the segment. `metrics get`, `metrics update` and `metrics delete` also exit with 2 when several metrics have the event name they are given. A CI job can therefore tell a wrong config key from an outage.

## License

[MIT](LICENSE)
