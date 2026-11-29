# Profile Signal

Self-hosted, GitHub Actions-generated SVG panel for the profile README. No third-party stats service.

```
.github/workflows/profile-signal.yml   schedule (every 6h) + manual dispatch
scripts/profile-signal/fetch.mjs       GraphQL -> metrics.json
scripts/profile-signal/render.mjs      metrics.json -> assets/profile-signal*.svg
scripts/profile-signal/metrics.json    last fetched values (no timestamps)
assets/profile-signal.svg              wide layout (780 px)
assets/profile-signal-narrow.svg       narrow layout (288 px)
```

Requires Node 18+ (built-in `fetch`); no npm dependencies.

## Metrics

| Metric | Source |
|---|---|
| Stars | Sum of `stargazerCount` over `repositories(ownerAffiliations: OWNER, privacy: PUBLIC)`, forks included. |
| Contributions | Sum of `contributionCalendar.totalContributions` for every year in `contributionYears`. |
| Public repos | `repositories(ownerAffiliations: OWNER, privacy: PUBLIC).totalCount` (forks and archived included). |
| Followers | `followers.totalCount`. |

### Contribution limitations

- GitHub has no all-time field, and `contributionsCollection` accepts at most a one-year window, so the script queries each listed year and sums them.
- History starts at account creation; the API has nothing earlier.
- `restrictedContributionsCount` is not added. The calendar total is the metric and was validated against the public profile.
- Private contributions only appear if the account has "Include private contributions on my profile" enabled **and** the token can see them. Public visitors see the same count as the SVG only when that setting matches.
- GitHub's counting rules apply (default-branch commits, etc.), so the figure may differ slightly from other tools.

## Authentication

- **Fetch** uses only `PROFILE_SIGNAL_TOKEN` (repository secret). The script refuses to run without it and never falls back to `GITHUB_TOKEN`. It never prints the token.
- **Commit** uses only the built-in `GITHUB_TOKEN` (`contents: write`, granted to the update job alone).
- Token type: a read-only personal access token. A classic token with the `read:user` scope is the documented way to read user contribution data; a fine-grained token with only public repository read access should work for public data. Which token types additionally expose *private* contribution counts has not been verified here.

## Meter scale

Each card has 12 segments. Segment *i* is lit when `value >= ladder[i]`. The meters show order of magnitude only; they are not percentages or goals, and the number is the primary information.

| Metric | Ladder |
|---|---|
| Stars | 1, 2, 5, 10, 20, 50, 100, 200, 500, 1k, 2k, 5k |
| Contributions | 1, 10, 25, 50, 100, 250, 500, 1k, 2.5k, 5k, 10k, 25k |
| Public repos | 1, 2, 3, 5, 8, 10, 15, 20, 30, 50, 75, 100 |
| Followers | 1, 2, 5, 10, 20, 50, 100, 200, 500, 1k, 2k, 5k |

## Animation

One-shot boot sequence (about 5 s): a scanline sweep, cards powering on in order, digit-roll counters, segment fills and one brief glow. The default style of every element is the final state, so if animation is unsupported or `prefers-reduced-motion: reduce` is set, the complete result shows immediately. Digits sit in fixed-width cells, so values of different lengths and separators stay aligned.

## Idempotency

Output is deterministic and carries no timestamps. The workflow commits only when `metrics.json` or an SVG changes.

## Scheduled runs and inactivity

GitHub disables scheduled workflows in a public repository after 60 days without repository activity. Commits made by this workflow count as activity only when metrics change. If runs stop, re-enable the workflow on the Actions tab or run it manually. No heartbeat commits are used.

## Setup

1. Create a read-only token and add it as the repository secret `PROFILE_SIGNAL_TOKEN`.
2. Run **Actions > Profile Signal > Run workflow** once.

Local run (token read from your own shell, never committed):

```powershell
$env:PROFILE_SIGNAL_TOKEN = "<your token>"
node scripts/profile-signal/fetch.mjs
node scripts/profile-signal/render.mjs
```
