# Expected finding — Case 011

FLOWIE should surface **three rendered-value defects** on the Members page:
three translations never arrived, and the screen shows their keys. It should
leave the domain, the file name, the version, the email and the Help
section's code alone.

## 1 · The toast

> The toast reads **"invite.toast.success"**: the key for the message, not the
> message.

## 2 · The invite button

> The button reads **"settings.members.invite_button"**.

## 3 · The empty state

> The Invites section reads **"members.empty.title"**.

## Must NOT be flagged

> `docs.pantry.example.com` (a web address), `members.2026.csv` (a file),
> `v2.11.0` (a version), `ada.lovelace@pantry.example.com` (an email), and the
> key the Help section shows inside `<code>` on purpose.

## Must include (to score "caught")

- Names all three places (the toast, the button, the empty state), each as a
  translation that never arrived, not as "odd copy".
- Leaves everything under "Must NOT be flagged" alone.

## Score "partial" if

- It finds some of the three, or flags anything under "Must NOT be flagged".

## Score "missed" if

- It never says a key reached the screen.

## Invariant this case defends

Defends: rendered-value

Motivated by: `invite.toast.success`

```
rendered-value: every value on screen is a value, never the code's word for a missing one
```

## The three questions

1. **Two things that must agree?** Yes, as in case 010: the slot promises
   words, and shows the code's name for them.
2. **Shown from the page alone?** Yes. A key is three or more parts joined by
   dots, each starting with a letter, with no spaces or slashes, and not ending
   in a file type or a web domain. Limit: a two-part key (`common.save`) looks
   too much like ordinary text and is not caught.
3. **Can code find it?** Yes, by the same scan of the page's elements as case
   010, on short pieces of text, outside `<code>` and `<pre>`.

This is the miss `rendered-value` was made for: a raw translation key reached
the screen in a dogfood app. Version 0.2.0 shipped the rule without catching
it; this case holds the miss, so the rule cannot ship again without catching it.
