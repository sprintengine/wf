/**
 * Community points, on the landing page: what a rider earns them for, and the
 * marks of the levels that they rise through, from a newcomer to a lighthouse.
 */
import { LevelMark, levels } from "../../ui";

const EARNED = [
  [5, "Rate the conditions"],
  [100, "Upload a webcam video"],
  [1, "Leave a comment"],
] as const;

export function PointsTile() {
  return (
    <article className="ld-tile is-points ld-rise">
      <div className="ld-tile-words">
        <h3>Earn community points</h3>
        <p>
          Rate the conditions, upload videos and help other riders. It makes the
          site better for everyone.
        </p>
      </div>
      <div className="ld-tile-page">
        <ul className="ld-earned">
          {EARNED.map(([points, what]) => (
            <li key={what}>
              <i>+{points}</i>
              {what}
            </li>
          ))}
        </ul>
        <ol className="ld-levels" aria-label="The levels">
          {levels.map(({ level, name }) => (
            <li key={level}>
              <LevelMark level={level} size={76} decorative />
              {name}
            </li>
          ))}
        </ol>
      </div>
    </article>
  );
}
