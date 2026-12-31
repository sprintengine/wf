/** The beach from above, the sea over it, and the way the wind or the swell
 * crosses the two: `angle` degrees from straight in. */
export function Shore({ angle }: { angle: number }) {
  return (
    <svg className="mb-1" width="40" height="40" viewBox="-20 -20 40 40">
      <rect className="fill-sea-1" x="-20" y="-20" width="40" height="20" />
      <rect className="fill-scene-sand" x="-20" width="40" height="20" />
      <path
        className="fill-none stroke-ground"
        transform={`rotate(${-angle})`}
        d="M0 -13V12M-6 6L0 12L6 6"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className="fill-none stroke-ink"
        transform={`rotate(${-angle})`}
        d="M0 -13V12M-6 6L0 12L6 6"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
