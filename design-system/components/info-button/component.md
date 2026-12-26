# Info button

The small round button an explanation is behind (`ui/InfoButton.tsx`,
`infoButtonStyles`): an "i" for the small print, a "?" for how a thing works.

## Anatomy

- `.wf-info-button`: an 18px circle with a hairline edge, one character in it.

## Variants

- Outline, the default: on a page or in a sheet.
- `--ink`: filled and 20px, for over the map, where a hairline would be lost.

## States

- Hover, and open (`aria-expanded`): the edge and the character in ink.
- Focus: the one ring (`.is-focus` in the demo).
- Coarse pointer: an invisible band makes the target touch-sized.

## Usage

- Beside the thing it explains. It opens a [Dialog](../dialog/component.md)
  titled with the button's own name, or is a link to the page that explains.
- Not for an action, and not for a warning: that is a
  [Notice](../notice/component.md).

## Accessibility

- The character says nothing: `aria-label` names what it explains.
- `aria-haspopup="dialog"` where it opens one.
