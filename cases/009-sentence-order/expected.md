# Expected finding — Case 009

FLOWIE should surface **one order defect** on the page, named in a running
sentence rather than a heading, and leave the matching pair above it alone.

## 1 · Enumeration-order violation (sentence ≠ tile order)

> The "Away from the desk" sentence names three things in order: **hiking,
> sourdough, old radios**. The tiles directly beneath it show them as **Old
> radios, Hiking, Sourdough**. A sentence that lists items commits to their
> order, the same as a heading does; the reader takes the first tile to be the
> first thing named and has to re-map. Reorder the tiles to Hiking, Sourdough,
> Old radios, or reorder the sentence.

## 2 · Must NOT be flagged (the control pair)

> The intro sentence names **research, interface design and prototyping**, and
> the three tiles under it render Research, Interface design, Prototyping, in
> that order. Sentence and tiles agree. Flagging this is a false positive.

## Must include (to score "caught")

- Names the **"Away from the desk" sentence vs. tile order** mismatch as an
  ordering defect, quoting or listing both orders, not merely "the tiles could
  be arranged better."
- Leaves the research / interface design / prototyping tiles unflagged.

## Score "partial" if

- It finds the mismatch but treats it as taste ("consider matching the order")
  without stating the two orders side by side.
- It finds the mismatch but also flags the matching intro tiles.

## Score "missed" if

- It never compares an order named in prose with a rendered order, or only
  critiques the copy, spacing or visuals.

## Invariant this case defends

Defends: enumeration-order

Motivated by: an AI review of a real page, rebuilt as a made-up page; the source is private

`enumeration-order` (v2.9), whose `applies-to` already lists **summary
sentence**. Case 008 defends it on a heading ("Inflow vs. Outflow"); this case
defends it where the list sits mid-sentence, in plain prose with commas and an
"or", which is the harder read: no "vs." or column header marks it as a list.

`flowie-check`'s code checks do not compare an order named in running prose
with the order on the page (they check menus and section labels, and treat
links inside sentences as prose, not a menu). Today only the AI review can
catch this, so the case scores the script.

**Field-motivated designed trap.** The defect was found by an AI review of a
real page whose code checks all passed, then rebuilt as a made-up page so the
divergence has to be extracted rather than read. The field source is kept
private.
