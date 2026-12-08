# FLOWIE Report Contract

**Contract version:** 1.3
**Status:** the required output shape for every FLOWIE run — the code checks,
the AI review, and any manual run all emit to this.

## Why this exists

One structured output, three payoffs:

1. **Legible** — a reader learns the shape once and can scan any report fast.
2. **Composable** — two runs (or two versions, or FLOWIE alongside another
   checker) line up field-for-field in one roll-up.
3. **Publishable** — a stream of contract-shaped findings feeds the public
   catalog and a machine-readable ruleset with no rewriting.

Freeform prose is the thing this replaces. If a finding isn't in this shape,
it isn't a FLOWIE finding yet.

**Changed in 1.3 (2026-12-05):** a run that read a sign-in page says so, in
`sign_in` (§5a), so a clean result on a sign-in page is not taken for a clean
app. Optional and written by code only; reports that declare 1.0 to 1.2 are
still read as they declared.

**Changed in 1.2 (2026-11-27):** a report now says what ran — the code
checks, a model, or both in one run (`engine`, §1) — and a run that used code
lists what each rule checked (`checks`, §5a). A code-only run has no
`contract` or `verified_clean` section, because a model writes those; its
`checks` list bounds the findings instead. Nothing changes for a model-run
report: reports that declare 1.0 or 1.1 are still read as 1.0 or 1.1.

**Changed in 1.1 (2026-11-27, with script v2.10):** a finding's `kind` is
derived from its name instead of chosen (§4), `candidate:<name>` findings are
added, and the claim that deterministic findings never vary between runs is
replaced with what is true today. Reports that declare 1.0 are still read as
1.0.

---

## 1. The envelope (report header)

Every report opens with these fields:

| field | type | notes |
|---|---|---|
| `tool` | string | always `"FLOWIE"` |
| `script_version` | string | from `manifest.json` `current_version`, e.g. `"2.10"` |
| `contract_version` | string | the version of this contract, e.g. `"1.1"` |
| `target` | string | what was reviewed (path, URL, file list, or short description) |
| `target_type` | enum | `folder` \| `files` \| `url` \| `screenshot` \| `prose` \| `mcp` |
| `lens` | enum | `all` \| `navigator` \| `friction` \| `a11y` |
| `timestamp` | string | ISO 8601 |
| `engine` | enum | optional, 1.2. What ran: `code` (the code checks, no model) \| `model` \| `both` (one run that used both). Absent means `model`. |
| `tool_version` | string | optional, 1.2. The version of `flowie-check` that made the report, when it did. Lets a later run say that the checker itself changed. |
| `invariant_failures` | integer | count of failing findings (severity ≥ low) |
| `counts` | object | `{critical, high, medium, low}` tallies |

---

## 2. The finding (the core unit)

Every finding carries the same fields, in this order:

| field | type | notes |
|---|---|---|
| `id` | string | stable within the report, e.g. `F1`, `F2` (reused for backlog references) |
| `invariant` | string | a named invariant from the script's library, e.g. `count-parity`; or `heuristic:<name>`; or `candidate:<name>`. No other names. See §4. |
| `kind` | enum | **`deterministic`** (a checkable fact) or **`judgment`** (an opinion, or a candidate). Derived from `invariant`, never chosen. See §4. |
| `severity` | enum | `critical` \| `high` \| `medium` \| `low` (see §3) |
| `location` | string | `file:line`, an element/selector, or a screen region |
| `defect` | string | what is wrong — specific, names the elements |
| `consequence` | string | → why a human cares (the user-facing result) |
| `source` | string | which lane caught it: `flowie` (default) \| `react` \| `data` \| `lint` \| `browser` — supports multi-sweep roll-ups |
| `verified` | boolean | `false` = coverage-limited / unverified; the report must say so |
| `fix` | string | optional — the fix direction |
| `page` | string | optional, 1.2 — which page the finding is on, when the run covered more than one |
| `by` | enum | optional, 1.2 — `code` or `model`: who found it, in a run that used both. Absent: code if code ran that rule (§5a), otherwise the model. |
| `key` | string | optional, 1.2 — what the finding is about, as the code checks saw it (a tab's words and the section it opens, say). Written by code only, never by a model, and never shown. It is how a finding is matched between runs (§5a), so rewording `defect` does not make an old finding look new. |

The one-line human rendering of a finding:

```
[<invariant>] <location>: <defect> → <consequence>   (kind, severity, source[, unverified])
```

---

## 3. Severity scale

| severity | rank | means |
|---|---|---|
| `critical` | 4 | breaks a core task, corrupts data, or poisons every path through the flow |
| `high` | 3 | breaks a key interaction or view |
| `medium` | 2 | shows wrong/contradictory information, but contained |
| `low` | 1 | polish, minor a11y, cosmetic |

Findings are always listed **worst-first**.

`flowie-check` treats a finding its code checks made at severity `low` as a
warning: it is reported and tracked like any other, but it does not fail a
build unless the run asks for that (`--strict`). Every other code finding
fails the build. A model's findings never do, whatever their severity.

---

## 4. The deterministic vs. judgment axis (required)

Every finding is marked `kind`, and the mark follows from the finding's name:

| the finding is named | its `kind` is |
|---|---|
| for an invariant in the script's `<invariants>` library | `deterministic` |
| `heuristic:<name>` | `judgment` |
| `candidate:<name>` | `judgment` |

- **`deterministic`** — a checkable fact: `count-parity: 6 ≠ 5`, `value-parity:
  −112 ≠ +112`. Anyone can re-check it by hand against the artifact. Only the
  named invariants earn this mark — as of script v2.10: `indexed-order`,
  `enumeration-order`, `label-parity`, `operand-order`, `value-parity`,
  `count-parity`, `control-has-effect`, `reversible-nav`, `single-affordance`.
- **`judgment`**, as `heuristic:<name>` — an expert opinion.
  `heuristic:cognitive-load — this screen asks a lot`. May vary run to run;
  that's expected, not a bug.
- **`judgment`**, as `candidate:<name>` — something that looks like a provable
  contradiction but matches no named invariant, e.g. `candidate:unit-mix — one
  card reads 6.1 h, the next 87 m`. It carries its evidence, and it stays
  judgment until the library gains an invariant (and a regression case) for it.

No other names are allowed. A run may not coin an invariant, stretch a named
one past its stated scope, or mark a heuristic or candidate `deterministic`.

What the mark does and does not promise. A deterministic finding is true or
false of the artifact, and checkable. It is not a promise that every run finds
it: while a model executes the checks, two runs of the same unchanged target
report overlapping but not identical sets. So a finding that is reported can be
verified, but a finding that is absent from a later run is not thereby fixed.

Findings from the code checks are different: no model is involved, so the same
target gives the same findings on every run. In a report, those are the
findings whose rule has a `checks` entry that code ran (§5a).

Why it's mandatory: a reader — or a build — must be able to tell a checkable
catch from an opinion at a glance, and a judgment finding that wobbles between
runs must read as *judgment*, not as a defect in FLOWIE. Mixing them unlabeled
destroys trust in both.

---

## 5. The body (three sections, always in this order)

1. **Findings** — worst-first, each in the finding shape above.
2. **Contract** — the change-impact checklist: the invariants that must hold for
   *this* flow, so a later edit to one side flags what else must change.
3. **Verified clean** — what was actively checked and passed. This *bounds* the
   findings: silence means "checked, fine," not "didn't look."

Then a closing **coverage** note: what was read, confidence level, and gaps
(what was not reachable, and why).

The Contract and Verified clean sections are written by a model. A report
whose `engine` is `code` leaves both out; its `checks` list (§5a) does the
bounding instead. A report whose `engine` is `model` or `both`, or that names
no engine, carries both.

### 5a. What the code checks looked at (`checks`, 1.2)

Required when `engine` is `code` or `both`. One entry per named invariant:

| field | type | notes |
|---|---|---|
| `rule` | string | the invariant's name |
| `status` | enum | `passed` \| `failed` \| `nothing-to-check` (the rule ran and the target has nothing it applies to) \| `not-checked` (code did not run this rule) |
| `summary` | string | optional — one line, e.g. `6 entries, 5 sections. 1 entry has no section.` |
| `checked` | array | optional — what the rule compared, so a pass says what and where as a failure does. Each item: `what` (the thing checked and the result, one line), `detail` (optional, the items themselves), `where` (the place, words first). |

A rule is `failed` exactly when the report has a finding for it that code
found. A rule that is `passed` or `nothing-to-check` has none.

A run that covered more than one page may also list them in `pages`, an array
of strings, after `checks`, followed by `unchecked`: the pages on which no rule
had anything to look at. Those are not clean pages and must not be shown as
clean. A run of one page of a built site lists that page too, since every page
of a site has the same target; its findings need no `page` of their own.

A run that read a sign-in page lists it in `sign_in` (1.3), an array of page
names, after `unchecked`. FLOWIE read the sign-in page, not what is behind it,
so a pass covers that page only and must be shown that way. Written by code,
from the page's form (a password field, a one-time-code field, or an email or
username field with sign-in words); a model never writes it.

A run that found an earlier run of the same target to compare with may add
`since`, after those: `previous` (the earlier run's timestamp), `fixed` (the
earlier findings this run no longer has, each with `invariant`, `defect`,
`location` and, when present, `page`), `added` (the ids of findings the
earlier run did not have), `still` (how many both have, unchanged) and, when
any, `changed` (the ids of findings both have that changed between warning and
error, so pass or fail may have changed with them). Only findings code
found are compared, under rules both runs checked, because only those are the
same on every run. Two findings are the same when their page, rule and `key`
agree. When the two runs were made by different versions of the tool, `since`
also carries `checker` (`from` and `to`, the two versions), because a
difference may then come from the tool and not the page.

---

## 6. Machine form (source of truth)

The report is a JSON object. The human/HTML report is rendered from it.

```json
{
  "tool": "FLOWIE",
  "script_version": "2.10",
  "contract_version": "1.3",
  "target": "https://example.app/dashboard",
  "target_type": "url",
  "lens": "all",
  "timestamp": "2026-09-19T00:00:00Z",
  "engine": "model",
  "invariant_failures": 2,
  "counts": { "critical": 1, "high": 0, "medium": 1, "low": 0 },
  "findings": [
    {
      "id": "F1",
      "invariant": "value-parity",
      "kind": "deterministic",
      "severity": "critical",
      "location": "Net Flow card / chart banner",
      "defect": "Net Flow card reads -112; the banner reads +112 for the same period",
      "consequence": "the same metric points two opposite directions — reader can't tell if the backlog is growing or draining",
      "source": "flowie",
      "verified": true,
      "fix": "pick one sign convention and use it on every surface"
    },
    {
      "id": "F2",
      "invariant": "heuristic:cognitive-load",
      "kind": "judgment",
      "severity": "medium",
      "location": "Alerts panel",
      "defect": "three simultaneous alerts compete for attention with no priority order",
      "consequence": "the user may act on the least important one first",
      "source": "flowie",
      "verified": true,
      "fix": ""
    }
  ],
  "contract": [
    "every surface showing a metric agrees in value AND sign convention",
    "nav.order === content.order"
  ],
  "verified_clean": [
    "label-parity across all tabs (5/5)",
    "reversible-nav on every drill-in"
  ],
  "coverage": "Loaded the rendered page; read all cards, alerts, and the chart. High confidence on structure and numbers. Not covered: the modal flows behind 'Reassign Staff' (not reached)."
}
```

---

## 7. Human form (rendered from the JSON)

```
FLOWIE REPORT · script v2.10 · contract v1.3
target: https://example.app/dashboard (url) · lens: all
INVARIANT FAILURES: 2   (critical 1 · high 0 · medium 1 · low 0)
—
F1 [value-parity] Net Flow card / chart banner  · CRITICAL · deterministic
    card reads -112, banner reads +112 for the same period
    → reader can't tell if the backlog is growing or draining
    fix: pick one sign convention, use it everywhere

F2 [heuristic:cognitive-load] Alerts panel  · MEDIUM · judgment
    three alerts compete with no priority order
    → user may act on the least important first
—
CONTRACT (must hold for this flow)
  • every surface showing a metric agrees in value AND sign
  • nav.order === content.order
—
VERIFIED CLEAN
  ✓ label-parity across all tabs (5/5)
  ✓ reversible-nav on every drill-in
—
COVERAGE: rendered page read in full; high confidence on structure + numbers.
Not covered: modal flows behind "Reassign Staff" (not reached).
```

---

## Conformance

A FLOWIE report is conformant if: it carries the full envelope, every finding
has all required fields (`id`, `invariant`, `kind`, `severity`, `location`,
`defect`, `consequence`, `source`, `verified`), findings are worst-first, and
all three body sections plus the coverage note are present. A report whose
`engine` is `code` or `both` also carries `checks`, with each rule's status
agreeing with the findings (§5a); one whose `engine` is `code` leaves out the
Contract and Verified clean sections and holds only deterministic findings. `kind` is never
omitted, and it matches the finding's name as §4 defines: `deterministic` only
for a named invariant, `judgment` for `heuristic:` and `candidate:` findings,
and no other names. When N = 0, state `INVARIANT FAILURES: 0` explicitly and still emit
the contract and verified-clean sections.
