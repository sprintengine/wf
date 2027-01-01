import { useState } from "react";
import { faceOfName, numberOf } from "../site/shared/face";
import { tv, type VariantProps } from "./tv";

export const avatarStyles = tv({
  slots: {
    base: "inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-well",
    image: "size-full object-cover",
  },
  variants: {
    size: {
      xs: { base: "size-7" },
      sm: { base: "size-control-sm" },
      md: { base: "size-control-md" },
      lg: { base: "size-18" },
      // A member's own page.
      xl: { base: "size-33 max-rail:size-18" },
    },
    // A friend of the reader's: a ring clear of the picture, whatever it stands on.
    friend: {
      true: { base: "outline-2 outline-offset-2 outline-chart-magenta" },
    },
  },
  defaultVariants: { size: "md" },
});

/*
 * The pictures a member without a photo has one of (site/shared/face.ts):
 * scenes of the sea and the sky, as oil paintings, posters and woodblock
 * prints. A member's is the place their account comes to in this order, so
 * redraw one in place: adding, removing or moving one gives members another.
 */
const files = import.meta.glob<string>("./avatars/*.webp", {
  eager: true,
  query: "?url&no-inline",
  import: "default",
});
const sized = (px: number) =>
  Object.keys(files)
    .filter((name) => name.endsWith(`-${px}.webp`))
    .sort()
    .map((name) => files[name]);
/** For a circle up to 48px, and for the larger ones, on a dense screen. */
const SMALL = sized(96);
const LARGE = sized(288);

/** What `Avatar` draws without a photo, for a small circle it cannot draw. */
export const riderPicture = (name: string, face = faceOfName(name)) =>
  SMALL[face % SMALL.length];

/** A name's colours, for a circle that is not a member's. */
export const faceColours = (name: string) => ({
  background: `var(--color-face-${1 + (numberOf(name.trim().toLowerCase()) % 4)})`,
  ink: "var(--color-face-ink)",
});

export type AvatarProps = VariantProps<typeof avatarStyles> & {
  name: string;
  /** The member's own (site/shared/face.ts), kept through a new name. The name's, left out. */
  face?: number;
  /** The member's photo. Their picture stands in where there is none, or it fails. */
  src?: string | null;
  className?: string;
};

/**
 * A face for a name. Decoration: the name is always written beside it, so a
 * screen reader is not told it twice. Nor is it told of a friend's ring: where
 * no words say that they are one, ", friend" goes beside the name.
 */
export function Avatar({
  name,
  face = faceOfName(name),
  src,
  size,
  friend,
  className,
}: AvatarProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const photo = src && broken !== src ? src : null;
  const styles = avatarStyles({ size, friend });
  const pictures = size === "lg" || size === "xl" ? LARGE : SMALL;
  return (
    <span className={styles.base({ className })} aria-hidden="true">
      <img
        key={photo}
        className={styles.image()}
        src={photo ?? pictures[face % pictures.length]}
        alt=""
        loading="lazy"
        onError={photo ? () => setBroken(photo) : undefined}
      />
    </span>
  );
}

const facesStyles = tv({
  slots: {
    base: "inline-flex shrink-0 -space-x-1.5",
    face: "ring-2",
  },
  variants: {
    // What they stand on, which is what cuts one out of the next.
    on: {
      ground: { face: "ring-ground" },
      sunken: { face: "ring-sunken" },
    },
  },
});

export interface FacesProps {
  people: readonly {
    id?: string;
    name: string;
    face?: number;
    src?: string | null;
  }[];
  on: "ground" | "sunken";
  size?: AvatarProps["size"];
  className?: string;
}

/** A few people in a row, overlapped: who is in a thread, beside how many. */
export function Faces({ people, on, size = "xs", className }: FacesProps) {
  const styles = facesStyles({ on });
  return (
    <span aria-hidden="true" className={styles.base({ className })}>
      {people.map((person) => (
        <Avatar
          key={person.id ?? person.name}
          name={person.name}
          face={person.face}
          src={person.src}
          size={size}
          className={styles.face()}
        />
      ))}
    </span>
  );
}
