import { useState } from "react";
import { tv, type VariantProps } from "./tv";

export const avatarStyles = tv({
  slots: {
    // One letter, in Inter, on the member's own colour.
    base: "inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-well font-body leading-none font-semibold text-face-ink",
    image: "size-full object-cover",
  },
  variants: {
    size: {
      xs: { base: "size-7 text-label" },
      sm: { base: "size-control-sm text-body" },
      md: { base: "size-control-md text-lead" },
      lg: { base: "size-18 text-title" },
      // A member's own page.
      xl: { base: "size-33 text-reading max-rail:size-18 max-rail:text-title" },
    },
    tone: {
      1: { base: "bg-face-1" },
      2: { base: "bg-face-2" },
      3: { base: "bg-face-3" },
      4: { base: "bg-face-4" },
    },
  },
  defaultVariants: { size: "md" },
});

type Tone = NonNullable<VariantProps<typeof avatarStyles>["tone"]>;
const TONES: readonly Tone[] = [1, 2, 3, 4];

/** The first letter of the name. */
export function initial(name: string): string {
  const letter = [...name.trim()][0];
  return letter ? letter.toUpperCase() : "?";
}

/** The colour a name has, the same one everywhere it is drawn. */
function toneOf(name: string): Tone {
  let sum = 0;
  for (const letter of name.trim().toLowerCase())
    sum = (sum * 31 + letter.codePointAt(0)!) >>> 0;
  return TONES[sum % TONES.length];
}

/** The colours `Avatar` has for a name, for a circle that cannot be one. */
export const faceColours = (name: string) => ({
  background: `var(--color-face-${toneOf(name)})`,
  ink: "var(--color-face-ink)",
});

/** What `Avatar` draws for a name without a photo, for where it cannot be drawn. */
export const letterFace = (name: string) => ({
  letters: initial(name),
  ...faceColours(name),
});

export type AvatarProps = Omit<VariantProps<typeof avatarStyles>, "tone"> & {
  name: string;
  /** The member's photo. Their letter stands in where there is none, or it fails. */
  src?: string | null;
  className?: string;
};

/**
 * A face for a name. Decoration: the name is always written beside it, so a
 * screen reader is not told it twice.
 */
export function Avatar({ name, src, size, className }: AvatarProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const photo = src && broken !== src ? src : null;
  const styles = avatarStyles({ size, tone: photo ? undefined : toneOf(name) });
  return (
    <span className={styles.base({ className })} aria-hidden="true">
      {photo ? (
        <img
          className={styles.image()}
          src={photo}
          alt=""
          onError={() => setBroken(photo)}
        />
      ) : (
        initial(name)
      )}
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
  people: readonly { id?: string; name: string; src?: string | null }[];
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
          src={person.src}
          size={size}
          className={styles.face()}
        />
      ))}
    </span>
  );
}
