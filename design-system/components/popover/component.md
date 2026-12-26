# Popover

A button that opens a small panel under itself (`ui/Popover.tsx`,
`popoverStyles`): a choice of a few, a thing's other actions, a grid of faces.

## Anatomy

- Trigger: a [Button](../button/component.md).
- Panel: `.wf-popover`, a floating card padded clear of its corner.
- Row: `.wf-popover__item`, a word or two; the chosen one is heavier and
  ticked (`.is-chosen`).

## Variants

- `align` start or end, `side` bottom or top: which way the panel opens.
- `grid`: six across, for pictures in place of words.

## States

- A row under the pointer takes the soft grey; the focus is the one ring.

## Usage

- For two to six short choices or actions. More, or anything to fill in, is a
  [Dialog](../dialog/component.md).
- A setting with a value in a sheet is a row with a native list instead.

## Accessibility

- The trigger carries `aria-expanded`; the panel is a named group of ordinary
  buttons, not a menubar.
- Opening moves the focus to the first row. Escape closes it and gives the
  focus back; a press outside, or the focus leaving, closes it.
- The chosen row says so with `aria-current`.
