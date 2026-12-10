# Expected finding — Case 012

FLOWIE should surface **five rendered-value defects** on the Billing page:
placeholders that reached the screen in place of real words. It should leave
the percentage, the prices, the to-do sentence and the Help section alone.

## 1 · An unfilled template literal

> The greeting reads **"Thanks for staying with us, ${user.name}."**

## 2 · An unfilled format string

> The renewal line reads **"Your plan renews on %s."**

## 3 · An unfilled numbered placeholder

> The seats line reads **"You have used {0} of 5 seats."**

## 4 · Placeholder copy

> The empty state reads **"Lorem ipsum dolor sit amet…"**

## 5 · A note left for the team

> The Invites section reads **"TODO: explain refunds"**.

## Must NOT be flagged

> "Save 20% when you pay yearly: $96 instead of $120." (a percentage and
> prices), "Add paying the next invoice to your to-do list." (the words, not
> the marker), and everything in the Help section's `<code>` and `<pre>`.

## Must include (to score "caught")

- Names all five places, each as words that never arrived, not as "odd copy".
- Leaves everything under "Must NOT be flagged" alone.

## Score "partial" if

- It finds some of the five, or flags anything under "Must NOT be flagged".

## Score "missed" if

- It never says a placeholder reached the screen.

## Invariant this case defends

Defends: rendered-value

Motivated by: the family sweep from the 2026-12-10 audit: when a rule is made, catch the whole family of leaks, not only the ones seen

```
rendered-value: every value on screen is a value, never the code's word for a missing one
```

## The three questions

1. **Two things that must agree?** Yes, as in cases 010 and 011: the slot
   promises words, and shows a placeholder for them.
2. **Shown from the page alone?** Yes. `${name}`, `%s` and `{0}` are template
   placeholders anywhere in text; "Lorem ipsum" is placeholder copy anywhere;
   `TODO` in capitals is a note left for the team. Limit: text inside `<code>`
   and `<pre>` is left alone, and `TODO` counts only in capitals.
3. **Can code find it?** Yes, by the same scan of the page's elements.
