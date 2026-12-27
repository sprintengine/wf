# Chip

A choice you can press (`ui/Chip.tsx`, `chipStyles`): a capsule in a row of
them, outlined in a hairline when it is off and filled in a soft grey when it
is on. Or a filter in use, with a cross,
that a press takes away. A word that only describes something is a
[Tag](../tag/component.md), not a chip.

## Anatomy

- Chip: `.wf-chip`, a `<button>` 32px tall (`sem.size.control.sm`),
  `sem.space.x3` across, round-ended, with no fill and a 1px edge in
  `sem.color.line`.
- Label: Inter at `sem.font.size.body`, `sem.font.weight.medium`, in
  `sem.color.ink-2`, in sentence case.
- Remove mark (optional): `.wf-chip__remove`, a 14px cross after the words, at
  60% so the words lead.
- Row: `.wf-chip-row`, chips wrapping with `sem.space.x2` between them.

## Variants

- **Choice**: `aria-pressed="false"` or `"true"`. On is filled in
  `sem.color.line`, the hairline's soft grey, with no edge and its words in
  `sem.color.ink` at `sem.font.weight.semibold`. Off is the outline with
  medium words in `sem.color.ink-2`. So on is told from off by the fill
  against the outline and by the weight, not by colour alone. It is quiet on
  purpose: a row of five or six chips that are on must not be the loudest
  thing on the page (2026-12-07). A row of choices can have one on (a single
  choice) or several (filters).
- **Link** (`href` in the kit): a choice that rides in the address, such as a
  channel's tag. An `<a>`, drawn the same, on with `aria-current="true"`.
- **Removable**: no `aria-pressed`; the cross says a press clears it ("Spots
  named 'Bally' ×"). Used for a filter in use, next to a quiet Clear.
- **Lit** (`variant="lit"`, the map's layer chips alone): a small line icon
  before the words. Off, a ghost: no edge or fill, the words in
  `sem.color.ink-muted`, `sem.color.well` under the pointer. On, it glows in
  its layer's colour (`glow`: wind, waves or weather, `--color-glow-*` in
  ui/theme.css): a fifth of it for the fill, its edge and icon in the colour
  (deeper on white), the words in `sem.color.ink`. No cross; 150 ms fade.

## States

- Hover: an off chip takes `sem.color.well` under the pointer (`.is-hover`
  in the demo), lighter than the fill of on and still outlined; a chip that
  is on stays as it is.
- Focus: the one ring, `sem.ring.width` of `sem.color.focus`,
  `sem.ring.offset` clear.
- Disabled: words in `sem.color.ink-disabled`, default cursor.
- Coarse pointer: never shorter than `sem.size.touch`.

## Usage

- For a few short choices that sit in a row and wrap: Any stars, 3+ stars, 4+
  stars; Today, Tomorrow, Weekend.
- Five or fewer exclusive options that all fit on one line read better as a
  [Segmented](../segmented/component.md) control.
- Never in capitals, never with a heading or a label set inside it.
- A chip is never the one filled action on a view; on is a state, not a call
  to act.

## Accessibility

- A real `<button type="button">` with `aria-pressed` for a choice; on is said
  by the fill against the outline and by the weight, as well as the colour.
- A removable chip names what it takes away in its words; the cross is
  `aria-hidden`. Give the button an `aria-label` such as "Remove: spots named
  Bally" where the words alone do not say it.
- Contrast: off, the words are 11.3:1 on the white ground and 11.9:1 on the
  dark one (10.4:1 and 10.8:1 inside a soft card). On, they are 14.6:1 on
  the fill over white and 12.9:1 over dark (13.4:1 and 11.2:1 inside a
  card). The fill itself is 1.3:1 against the ground, which is why the
  weight and the outline say on as well.
