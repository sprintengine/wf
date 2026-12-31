# Avatar

A face for a name (`ui/Avatar.tsx`, `avatarStyles`): the member's photo, or one
of fifty pictures of the sea and sky. Decoration: the name is always written
beside it.

## Anatomy

- Circle: `.wf-avatar`, `sem.radius.full`, on `sem.color.well`, no ring.
- Photo, or a picture from `ui/avatars`: `.wf-avatar__image`, an `<img alt="">` that fills the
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
- The picture comes from the account, so a member has the same one
  everywhere. Never pick one by hand, and never at random.
- The picture says nothing about the member: not what they ride, nor how well.

## Accessibility

- `aria-hidden="true"` on the circle and `alt=""` on the photo: the name beside
  it is what is read, once.
