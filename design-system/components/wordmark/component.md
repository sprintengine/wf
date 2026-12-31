# Wordmark

The site's name, drawn with a wave in its letters (`ui/Wordmark.tsx`,
`wordmarkStyles`; the paths are `ui/wordmarkArt.ts`).

## Anatomy

- Mark: `.wf-wordmark`, one em tall at `sem.font.size.wordmark` (23px;
  `sem.font.size.wordmark-sm`, 21px, on a phone): "wingfoil" in the outlines of
  Fraunces semibold, at the face's 72pt optical size, in `sem.color.ink`.
- Ending: ".ie" in Fraunces' medium italic, in the accent
  (`sem.color.chart-magenta`).
- Wave: the lower part of the letters, at 65 % of their colour. It builds to a
  crest in the l, drops down a steep face and runs on through the ending. Its
  whitewater blows back from the crest through the i and the o. Neither is
  drawn outside the letters.
- wingfoiler, the UK site's, has no domain: the arm of its r is drawn out as
  the top of Force 5's 5, the word fades to 84 % of `sem.color.ink`, and the
  arm's tip and a full stop are in the accent.

## Variants

- **md** (`.wf-wordmark`, the default): the top bar and the site menu's head.
- **lg** (`--lg`): `sem.font.size.title` (30px), where a page is about the
  site itself.
- **bright** (`WordmarkArt`'s `wave="bright"`): the shades swapped, so that the
  wave and its whitewater are the brighter part. No page uses it yet.

## States

- None of its own. In the top bar it sits in a link home, which takes the one
  focus ring.

## Usage

- Fraunces belongs to the wordmark, to the Force 5 lettering (`ui/Force5.tsx`)
  and to a spot's name as the title of its own page, and to nothing else: no heading, no name in a list, no figure.
- Always lower case, always with ".ie" (wingfoiler: always with its full stop), never restyled, recoloured or set in
  capitals.
- One wordmark a view, at the left of the [Top bar](../top-bar/component.md).

## Accessibility

- A picture named with the site's name, sized in ems, so it scales with the
  reader's settings.
- The link round it names where it goes ("wingfoil.ie, the Spot finder").
- Contrast, above the wave: the name 18.8:1 (light) and 17.5:1 (dark); ".ie"
  6.6:1 and 6.8:1. The wave is decoration: the letters are read by their whole
  shape.
