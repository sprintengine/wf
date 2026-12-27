# File tile

The way to add a picture, in the shape of what it will become
(`FileTile` in `ui/FileButton.tsx`, `fileTileStyles`).

## Anatomy

- `.wf-file-tile`: a `<label>`, filled with the control's grey, no frame.
- `.wf-file-tile__input`: the browser's own file control, over the whole tile
  and invisible.

## Variants

- None. The caller gives it the size of the pictures it stands among.

## States

- Hover, and a file dragged over it (`data-over`): a shade deeper.
- Focus: the one ring, on the tile (`.is-focus` in the demo).

## Usage

- Last in a row or grid of pictures. Where there are no pictures, use
  `FileButton`: the same control behind an ordinary
  [Button](../button/component.md).
- Leave it out once no more may be added.

## Accessibility

- The native control keeps its keys and its role; `aria-label` names it.
- Dropping a file is an extra, never the only way.
