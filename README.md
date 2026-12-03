# Bases Goal Milestones

Bases Goal Milestones reads your Obsidian Bases `.base` files and goal frontmatter to render a quarterly and annual roadmap with weighted completion rings, dependency blockers, and horizon rollups inside your vault. Everything runs locally on your Markdown notes with zero cloud sync and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/bases-goal-milestones/HEAD/docs/bases-goal-milestones.gif" alt="Bases Goal Milestones cycling through completion rings, dependency blockers, and quarterly review exports" width="720">

## Features

### Weighted completion rings and Bases roadmap views

<img src="https://raw.githubusercontent.com/theluckystrike/bases-goal-milestones/HEAD/docs/roadmap-completion-rings.png" alt="Bases Goal Milestones overview showing completion rings and horizon progress cards" width="720">

Annual plans fall apart when milestones live in one app and daily work lives in Obsidian. By mid-quarter, nobody knows which deliverables actually moved the needle.

Bases Goal Milestones scans the Markdown goal notes you already maintain in Obsidian. You can scope the roadmap with a standard `.base` YAML snippet (`file.inFolder`, `file.hasTag`, `quarter ==`, `horizon ==`, `owner ==`) or rely on your default folder and tag settings. Each goal card calculates weighted completion directly from frontmatter `milestones` lists or inline `- [x]` and `- [ ]` task lines. Completion rings switch state automatically between complete, on-track, at-risk, and blocked so stalled initiatives stand out right away.

### Cross-goal dependency blockers and cycle alerts

<img src="https://raw.githubusercontent.com/theluckystrike/bases-goal-milestones/HEAD/docs/roadmap-dependency-blockers.png" alt="Bases Goal Milestones dependency blocker pills and unresolved upstream warnings" width="720">

A goal at 70% looks healthy until you realize its final milestone waits on another team's unfinished release. Manual status updates hide those chains until launch week.

The engine reads `depends_on` frontmatter arrays and inline `blocked_by` task annotations across every scanned goal note. If an upstream dependency sits below 100% completion, the downstream goal flags as blocked with the exact owner and upstream progress percentage. Circular dependency loops get caught automatically before they distort your roadmap. Horizon rollups group goals by quarter or annual window so you see completion rate, milestone totals, and active blocker counts at a glance.

### Pro quarterly review Markdown and CSV export

<img src="https://raw.githubusercontent.com/theluckystrike/bases-goal-milestones/HEAD/docs/roadmap-pro-review-export.png" alt="Bases Goal Milestones Pro quarterly review Markdown briefing and RFC-4180 CSV export" width="720">

Quarterly planning sessions outgrow six goals quickly. When you coordinate product launches, infrastructure upgrades, and hiring plans across four quarters, hand-building review tables eats your Friday afternoon.

NoteMods Pro raises the tracking cap from 6 goals to 150 goals across unlimited quarters and annual horizons. One command writes a dated quarterly review Markdown briefing, an RFC-4180 goal roadmap CSV, and an RFC-4180 dependency blockers CSV straight into your configured vault export folder.

## Install

Install Bases Goal Milestones directly in Obsidian through BRAT or a manual GitHub release download.

1. Open Settings, go to Community plugins, and install BRAT if you don't already have it.
2. Open BRAT settings, select Add Beta plugin, and enter `theluckystrike/bases-goal-milestones`.
3. Enable Bases Goal Milestones under Community plugins and run `Open goal and milestone roadmap` from the command palette.

## Usage

Add YAML frontmatter to each goal note and list weighted milestones with standard Markdown checkboxes.

```yaml
---
type: goal
quarter: Q4 2026
horizon: Q4 2026
owner: Elena
depends_on:
  - Launch API v2
target_date: 2026-12-20
---
- [x] Finalize SAML specification (weight: 2, due: 2026-11-15)
- [ ] Complete security vendor audit (weight: 3, due: 2026-12-10, blocked_by: Vendor slot)
```

Embed a live roadmap inside any planning hub note with a `bases-goal-milestones` code block. Paste a `.base` YAML snippet inside the block to filter by folder, tag, quarter, horizon, or owner.

```bases-goal-milestones
views:
  - type: table
    name: Q4 Product Roadmap
    filters:
      and:
        - file.inFolder("Goals")
        - file.hasTag("goal")
        - quarter == "Q4 2026"
```

## Settings

Open Settings and select Bases Goal Milestones to configure your vault defaults. Scope folder and Scope tag limit which notes the plugin scans when no `.base` snippet is provided. Default horizon focuses the modal on a single quarter or annual window automatically.

Export folder sets where NoteMods Pro writes dated quarterly review Markdown files and RFC-4180 CSV tables.

## FAQ

### Does Bases Goal Milestones modify my goal notes

No. Reading goal frontmatter, computing completion rings, and resolving dependency blockers are strictly read-only. The plugin only writes new files inside your export folder when you run the Pro review export command.

### How are milestone weights calculated

Each milestone defaults to a weight of `1`. Add `(weight: 3)` to an inline task or `weight: 3` inside a frontmatter milestone object to give major deliverables more influence on the goal's completion ring.

### What happens if two goals depend on each other

The dependency resolver runs a cycle check across all `depends_on` links. Both goals receive a `cycle` blocker badge so you can untangle the loop without crashing or freezing your vault.

## NoteMods Pro

The free MIT core handles weighted completion rings, inline and frontmatter milestones, dependency blocker detection, horizon rollups, embedded `.base` views, and clipboard Markdown summaries for up to 6 goals with no account required. NoteMods Pro raises the limit to 150 goals across unlimited quarters and writes dated quarterly review Markdown and RFC-4180 CSV files into your vault.

NoteMods Pro costs $29 once (Tier 2, next $49, final $79) or $9 a month, and one sponsorship activates Pro across every NoteMods plugin.

- [Sponsor $29 once on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565) for lifetime Tier 2 Pro access.
- [Sponsor $9 a month on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564) for monthly Pro access.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=bases-goal-milestones&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Bases Goal Milestones makes no network requests. Sign in uses the GitHub device flow. Bases Goal Milestones sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Bases Goal Milestones sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request roadmap features on the [Bases Goal Milestones GitHub repository](https://github.com/theluckystrike/bases-goal-milestones/issues). You can also browse the [NoteMods documentation](https://notemods.com/docs/bases-goal-milestones/) and starter vault templates at [notemods.com](https://notemods.com/starter-vault/).
