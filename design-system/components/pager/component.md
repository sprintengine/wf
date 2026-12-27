# Pager

Previous and next through a long list, with its pages between them
(`ui/Pager.tsx`, `pagerStyles`). Its buttons are the Button component's small
outlined ones.

## Anatomy

- Container: `.wf-pager`, a `nav` labelled "Pages", a centred row
  `sem.space.x3` apart, `sem.space.x2` above.
- Previous: `.wf-button.wf-button--sm`, a 16px left chevron before its words.
- Pages: `.wf-pager__pages`, small icon-sized buttons, tabular: the first,
  the last, the one in view and its neighbours. The one in view is soft, the
  rest quiet.
- Gap: `.wf-pager__gap`, "…", for two pages or more left out.
- Next: the same button, a 16px right chevron after its words.

## Variants

- None. One page or none to turn to draws nothing at all: an empty list is one
  page.

## States

- First page: Previous disabled. Last page: Next disabled.
- Hover and focus: the outlined button's own (`.is-hover` and `.is-focus` in
  the demo).

## Usage

- Under a list of listings, threads or mentions, centred under its column.
- Count pages from one.
- No filled button here: the pager is never the view's one action.

## Accessibility

- A `nav` with `aria-label="Pages"`; the page in view carries
  `aria-current="page"`, and "Page 2 of 7" is said as it changes.
- The chevrons are `aria-hidden`; the words name the buttons.
- Disabled ends are real `disabled` buttons, skipped by the tab order; on a
  coarse pointer each button is at least `sem.size.touch` tall.
- Each page is named "Page 3", not a bare figure. On a phone Previous and
  Next are their chevrons, with the words kept for a screen reader.
