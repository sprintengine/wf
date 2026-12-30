import { choiceName, FORCE5 } from "../../force5/src/lead";
import { Force5 } from "../../ui";

/** A forecast's name where a rider picks or reads it: Force 5 in its own lettering, the others in words. */
export function ModelName({ id }: { id: string }) {
  const name = choiceName(id);
  // In a span of the text's own face, so its baseline is its neighbours'.
  return <span>{name === FORCE5 ? <Force5 /> : name}</span>;
}
