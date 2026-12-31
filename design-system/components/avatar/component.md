# Avatar

A face for a name (`ui/Avatar.tsx`, `avatarStyles`): the member's photo, or one
of fifty little drawings on a soft colour. Decoration: the name is always written
beside it.

## Anatomy

- Circle: `.wf-avatar`, `sem.radius.full`, no ring, on one of
  `sem.color.face-1` to `face-4` (`--tone-1` to `--tone-4`).
- Drawing: `.wf-avatar__glyph`, strokes in `sem.color.face-ink`, 64% of the
  circle. The fifty are in `ui/riderGlyphs.ts`.
- Photo (optional): `.wf-avatar__image`, an `<img alt="">` that fills the
  circle, cropped to it.

## Variants

- **sm** (`--sm`): `sem.size.control.sm`. A row in a list, a notification.
- **md** (the default): `sem.size.control.md`.
- **lg** (`--lg`): 72px. A profile's head.

## States

- None.

## Usage

- Always with the name written beside it, in Inter; the avatar never stands in
  for the name.
- The drawing and its colour come from the account, so a member has the same one
  everywhere. Never pick one by hand, and never at random.
- The drawing says nothing about the member: not what they ride, nor how well.

## Accessibility

- `aria-hidden="true"` on the circle and `alt=""` on the photo: the name beside
  it is what is read, once.
- Contrast: the drawing is at least 9.3:1 on each of the four colours, in
  both themes.
