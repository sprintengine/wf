/**
 * Which face a member without a photo has: a number the kit turns into a
 * drawing and a colour (ui/Avatar.tsx). It comes from their account's id, so a
 * new name keeps the face, and it is one of so few that the id cannot be read
 * back from it. Where an answer must not carry the id, it carries this.
 */

/** Fifty drawings, each in four colours. */
export const FACES = 200;

/** What a deleted account's row is called, wherever its words still stand. */
export const FORMER_MEMBER = "Former member";

function numberOf(words: string): number {
  let sum = 0;
  for (const letter of words) sum = (sum * 31 + letter.codePointAt(0)!) >>> 0;
  return sum % FACES;
}

/** The face a name alone has, however it is spaced or cased. */
export const faceOfName = (name: string) => numberOf(name.trim().toLowerCase());

/** The face a member has. Everyone who has left has the same one. */
export const faceOf = ({
  id,
  displayName,
}: {
  id: string;
  displayName: string;
}) => (displayName === FORMER_MEMBER ? faceOfName(displayName) : numberOf(id));
