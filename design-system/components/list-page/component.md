# List page

A page of parts (`ui/ListPage.tsx`, `listPageStyles`): its list down the left,
each row with its line icon, and the chosen part beside it. Your account and
Help are drawn with it.

## Anatomy

- Title: `.wf-list-page__title`, the page's name over the list, in
  `sem.font.size.title`.
- Group: `.wf-list-page__group`, rows that belong together. A name
  (`.wf-list-page__name`) in `sem.color.ink-muted` stands over it where the
  group needs one ("Settings").
- Row: `.wf-list-page__row`, a link, since each part has an address of its
  own. 38px tall, an 18px icon and one or two words, in `sem.color.ink-2`.
- Part: what the row opens. `PartHead` is its name
  (`.wf-list-page__part-title`), a line under it (`.wf-list-page__lead`) and
  its buttons on the right.

## Variants

- **A wide screen** (from 900px): the list keeps in sight as a long part
  scrolls. An address that names no part shows the first.
- **Phone** (`--phone`): the list is the first screen, each group in a soft
  card (`sem.color.sunken`, `sem.radius.surface`) with rows 56px tall. A row
  says what a setting stands at (`.wf-list-page__value`). A part is the next
  screen, with a link back to the list over it.

## States

- Hover: `sem.color.sunken` under the pointer (`.is-hover` in the demo).
- Current: `aria-current="page"`, on `sem.color.sunken` in semibold and
  `sem.color.ink`.
- Focus: the one ring, `sem.ring.width` of `sem.color.focus`.

## Usage

- For a page whose parts are each worth an address: an account, help. A few
  values that change what is shown in place are a
  [Segmented](../segmented/component.md) control, and the parts of one panel
  are [Tabs](../tabs/component.md).
- One list deep. A part with parts of its own is a page of its own.
- A word or two a row, and no number beside it.

## Accessibility

- The list is a `nav` named by the page's title; the part is a region named by
  its row, and its name is the page's `h1`.
- On a phone the focus goes to the part as it opens, and back to its row in the
  list as it closes.
- Contrast: row words 10.4:1 (light) and 10.8:1 (dark) on the ground.
