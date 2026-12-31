import { useState } from "react";
import { faceOfName } from "../site/shared/face";
import { RIDER_GLYPHS } from "./riderGlyphs";
import { tv, type VariantProps } from "./tv";

export const avatarStyles = tv({
  slots: {
    // One little drawing, on the member's own colour.
    base: "inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-well text-face-ink",
    image: "size-full object-cover",
    glyph: "size-16/25 fill-none stroke-current stroke-2",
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

const GLYPHS: readonly (readonly string[])[] = Object.values(RIDER_GLYPHS);

const toneOf = (face: number): Tone => TONES[face % TONES.length];

/** The drawing a face has. Every one of them comes in every colour. */
const glyphOf = (face: number) =>
  GLYPHS[Math.floor(face / TONES.length) % GLYPHS.length];

const coloursOf = (face: number) => ({
  background: `var(--color-face-${toneOf(face)})`,
  ink: "var(--color-face-ink)",
});

/** A face's colours by a name alone, for a circle that is not a member's. */
export const faceColours = (name: string) => coloursOf(faceOfName(name));

/** What `Avatar` draws without a photo, for where it cannot be drawn. */
export const riderFace = (name: string, face = faceOfName(name)) => ({
  icon: glyphOf(face),
  ...coloursOf(face),
});

export type AvatarProps = Omit<VariantProps<typeof avatarStyles>, "tone"> & {
  name: string;
  /** The member's own (site/shared/face.ts), kept through a new name. The name's, left out. */
  face?: number;
  /** The member's photo. Their drawing stands in where there is none, or it fails. */
  src?: string | null;
  className?: string;
};

/**
 * A face for a name. Decoration: the name is always written beside it, so a
 * screen reader is not told it twice.
 */
export function Avatar({
  name,
  face = faceOfName(name),
  src,
  size,
  className,
}: AvatarProps) {
  const [broken, setBroken] = useState<string | null>(null);
  const photo = src && broken !== src ? src : null;
  const styles = avatarStyles({ size, tone: photo ? undefined : toneOf(face) });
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
        <svg
          className={styles.glyph()}
          viewBox="0 0 24 24"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {glyphOf(face).map((d) => (
            <path key={d} d={d} />
          ))}
        </svg>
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
