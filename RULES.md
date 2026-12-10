# FLOWIE rules

<!-- Made by `npm run rules-page` from src/report/rules.ts and the critique script. Do not edit by hand. -->

FLOWIE checks that the parts of a page agree with each other. It has 10 rules. Code checks 7 of them, for free and with the same result every run. An AI review, which you switch on with `--review`, checks the rest, and the parts of a rule code cannot see.

- An **error** fails the run.
- A **warning** is shown and fails the run only with `--strict`.
- What the AI review finds never fails the run.

| Rule | What it checks | Checked by |
| --- | --- | --- |
| [`label-parity`](#label-parity) | Labels match their destinations | Code |
| [`count-parity`](#count-parity) | Menu entries and sections match up | Code |
| [`indexed-order`](#indexed-order) | Menu order matches page order | Code |
| [`control-has-effect`](#control-has-effect) | Every control does something | Code, in part; the AI review, all of it |
| [`enumeration-order`](#enumeration-order) | Items follow the order the text names | Code |
| [`operand-order`](#operand-order) | Calculation inputs read in order | Code |
| [`rendered-value`](#rendered-value) | Every value on screen is a real value | Code |
| [`value-parity`](#value-parity) | The same number agrees everywhere it appears | AI review |
| [`reversible-nav`](#reversible-nav) | Every way in has a way back | AI review |
| [`single-affordance`](#single-affordance) | One change has one control | AI review |

## `label-parity`

**Labels match their destinations.**

Applies to: nav ↔ section, tab ↔ panel, link ↔ destination.

A problem it catches: A tab says "Billing" and opens a section headed "Payments".

Checked by: code.

A label whose words all appear in its destination, with words added or dropped, is a warning: a tab "About" that opens "About us". Any other mismatch is an error.

## `count-parity`

**Menu entries and sections match up.**

Applies to: nav ↔ content, filter chips ↔ result groups.

A problem it catches: A menu has 8 entries and the page has 7 sections, or a "Security" section sits between listed sections with no entry of its own.

Checked by: code.

A section that sits among the sections a menu lists, with no entry of its own, is a warning, since leaving one out is sometimes meant. An entry with no section is an error.

Limits:

- A section before the menu's first or after its last is not checked, so a hero or a closing section is never flagged.
- A page that no other page links to is not caught yet.

## `indexed-order`

**Menu order matches page order.**

Applies to: side nav, table of contents, breadcrumb, tab strip, stepper.

A problem it catches: The menu lists Profile, Billing, Team; the page shows Billing first.

Checked by: code.

Every problem code finds is an error.

## `control-has-effect`

**Every control does something.**

Applies to: filter, sort, search, toggle.

A problem it catches: A "Learn more" link whose address is "#", or a link to "#terms" on a page with no such section.

Code checks: every link has a working address.

The AI review checks the whole rule: every control does something.

A link for the page you are on (aria-current), such as the last step of a breadcrumb, with no address is a warning: the page works, but it should be plain text. Any other link with nowhere to go is an error.

Limits:

- Links to other pages are not followed. Use a link checker for those.
- Whether a button, filter or sort changes anything takes a click, so only the AI review checks it.

## `enumeration-order`

**Items follow the order the text names.**

Applies to: heading, legend, caption, summary sentence, column-header group.

A problem it catches: A heading says "Inflow vs. Outflow" above a chart that shows Outflow first.

Checked by: code.

Every problem code finds is an error.

## `operand-order`

**Calculation inputs read in order.**

Applies to: derived value shown beside its inputs — net, delta, difference, remaining, variance, subtotal.

A problem it catches: A card shows Out, then In, beside "Net = In − Out".

Checked by: code.

Every problem code finds is an error.

Limits:

- Code checks only a printed subtraction formula. Anything else needs the AI review.

## `rendered-value`

**Every value on screen is a real value.**

Applies to: any slot that promises a value — a cell, a label, a greeting, a count, a date.

A problem it catches: A role reads "undefined", a card reads "NaN GB", a greeting reads "Welcome back, {{user.firstName}}."

Checked by: code.

Every problem code finds is an error.

Limits:

- Only short text (up to four words) is checked for `undefined`, `NaN`, `Invalid Date` and `[object Object]`, and `null` only when it is all the text, so a sentence about code is left alone. Text inside `<code>` and `<pre>` is never checked.
- Template tags (`{{name}}`, `${name}`, `{name}`, `{0}`, `%s`, `%d`, `%@`) and placeholder copy (Lorem ipsum; `TODO`, `FIXME`, `TBD` in capitals) are caught in text of any length. A page that shows `TBD` on purpose (an event date not yet set) is flagged too.
- A raw translation key is caught when it has three or more parts joined by dots, each starting with a letter, and does not end in a file type or web domain: `invite.toast.success` is caught, a two-part key such as `common.save` is not.

## `value-parity`

**The same number agrees everywhere it appears.**

Applies to: one metric on two or more surfaces — card ↔ banner, summary ↔ table, badge ↔ detail row; a total, net, percentage, or remainder shown beside the figures it is computed from.

A problem it catches: A card reads −112 net while the banner above it reads +112 net today.

Checked by: the AI review (`--review`). It never fails the run.

## `reversible-nav`

**Every way in has a way back.**

Applies to: back, breadcrumb, close, cancel.

A problem it catches: A settings screen opens with no back, close or cancel.

Checked by: the AI review (`--review`). It never fails the run.

## `single-affordance`

**One change has one control.**

Applies to: mode toggle, view switch, segmented control, show/hide disclosure.

A problem it catches: A Legible/Raw toggle and a "show proof" link switch the same view.

Checked by: the AI review (`--review`). It never fails the run.

## Limits of the code checks, on every rule

- Order is read from the page's code, not from where CSS moves things on screen.
- A letter in its own tag (`<span>S</span>ettings`) reads as a separate word.
- A sign-in page is recognised by its form, and only that page is read: a password field, a one-time-code field, or an email or username field with a heading or button that says sign in or log in, in English. A sign-in that is only a button ("Continue with Google"), or worded in another language, is checked as if it were the page.
