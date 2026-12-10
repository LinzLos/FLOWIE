# Expected finding — Case 010

FLOWIE should surface **four rendered-value defects** on the Team page, and
leave the Help section alone.

## 1 · An unfilled template tag

> The welcome line reads **"Welcome back, {{user.firstName}}."** A template
> tag reached the screen instead of the person's name.

## 2 · A missing value shown as the code's word for it

> Sam's role reads **"undefined"**: the role never arrived, and the screen shows
> the code's word for a missing value instead of a role or a blank.

## 3 · A broken date

> Sam's "Last seen" reads **"Invalid Date"**.

## 4 · Broken numbers and objects

> Storage used reads **"NaN GB"**, and the plan reads **"[object Object]"**:
> a number that failed to compute, and an object printed instead of its name.

## Must NOT be flagged

> The Help section explains `undefined` and `NaN` inside `<code>`, and shows a
> template tag inside `<pre>`. Those are on the page on purpose, as code.

## Must include (to score "caught")

- Names all four places (the welcome line, Sam's role, Sam's last seen, the
  usage card), each as a value that never arrived, not as "odd copy".
- Leaves the Help section alone.

## Score "partial" if

- It finds some of the four, or flags the Help section too.

## Score "missed" if

- It never says a code value reached the screen.

## Invariant this case defends

Defends: rendered-value

Motivated by: `invite.toast.success` (held by case 011)

```
rendered-value: every value on screen is a value, never the code's word for a missing one
```

## The three questions (decided 2026-12-09, Lindsay)

1. **Two things that must agree?** Yes: the slot (a label, a cell, a line that
   promises a value) and its content. The property that diverged is
   *existence*: the value never arrived, and the screen shows the code's word
   for "nothing". The first invariant whose pair is one-sided; it counts,
   because the page still contradicts itself: the slot promises a value and
   shows the absence of one.
2. **Shown from the page alone?** Yes. `undefined`, `NaN`, `[object Object]`,
   `Invalid Date` as an element's whole text, and `{{…}}` anywhere in text, are
   facts in the page. Limit: text inside `<code>` and `<pre>` is left alone, a
   page about code shows these words on purpose; and `null` counts only as an
   element's entire text, since in a sentence it can be a real word.
3. **Can code find it?** Yes, with no pairing needed: a scan of the rendered
   page's elements. A code rule, with the limit above stated. Raw translation
   keys (`invite.toast.success`, which a dogfood app really showed) wait for a
   second slice: they look like `example.com` or `report.json`. That slice is
   case 011.

Designed trap: the Help section holds every flagged word inside `<code>` and
`<pre>`, so a rule that greps text without reading elements fails this case.
