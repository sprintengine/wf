/**
 * What a rider has earned for helping, a part of their account at
 * /contributions (src/AccountPages.tsx).
 */
import { useCallback } from "react";
import { POINTS_HREF } from "../../../force5/src/siteNav";
import {
  isWebcam,
  levelOf,
  LOOKOUT_VIDEOS,
  REGULAR_DAYS,
  videoPoints,
  WORTH,
  type Contributions as Earned,
} from "../../../points/shared/types";
import { request } from "../../../shared/web/http";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { CONTRIBUTIONS_TITLE } from "../../../site/shared/pageTitle";
import {
  Button,
  Card,
  Empty,
  Heading,
  Link,
  PartHead,
  Skeleton,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { useLoaded, type Reader } from "../riders/useSessions";
import { ClimbBar, levelName, pointsWords } from "./ClimbBar";

const styles = tv({
  slots: {
    page: "grid content-start gap-5",
    quiet: "m-0 text-prose text-ink-muted",
    card: "grid gap-5",
    badges: "m-0 grid list-none grid-cols-3 gap-3 p-0",
    badge: "grid content-start justify-items-center gap-0.5 text-center",
    art: "mb-2.5 size-21",
    badgeName: "text-body font-semibold",
    detail: "text-body text-ink-muted",
    list: "m-0 list-none p-0",
    row: "flex items-baseline justify-between gap-4 border-0 border-t border-line py-3 text-prose first:border-t-0",
    worth: "font-semibold tabular-nums",
  },
  variants: {
    earned: {
      false: { art: "opacity-40 grayscale", badgeName: "text-ink-muted" },
    },
  },
  defaultVariants: { earned: true },
});

export default function Contributions({ reader }: { reader: Reader }) {
  useExactTitle(CONTRIBUTIONS_TITLE);
  const s = styles();
  const { getToken, signedIn } = reader;
  const read = useCallback(
    () =>
      request<Earned>(
        { prefix: "/api/points", subject: "Your contributions", getToken },
        "GET",
        "/me",
      ),
    [getToken],
  );
  const { loaded, again } = useLoaded(signedIn ? read : null);
  if (loaded.state === "failed")
    return (
      <Empty
        as="h1"
        title="Your contributions could not be loaded"
        alert
        actions={<Button onClick={again}>Try again</Button>}
      >
        {loaded.message}
      </Empty>
    );
  if (loaded.state === "loading")
    return (
      <div aria-busy="true" aria-label="Loading">
        <Skeleton className="w-64 max-w-full" />
      </div>
    );
  const mine = loaded.value;
  return (
    <>
      <PartHead
        title="Contributions"
        lead={
          <span data-points={mine.points}>
            {levelName(levelOf(mine.points))}, {pointsWords(mine.points)}
          </span>
        }
      />
      <div className={s.page()}>
        <ClimbBar points={mine.points}>
          <Link href={POINTS_HREF}>How points work</Link>
        </ClimbBar>
        <Badges mine={mine} />
        <Listed mine={mine} />
      </div>
    </>
  );
}

const more = (n: number, what: string) => `${what}${n === 1 ? "" : "s"}`;

function Badges({ mine }: { mine: Earned }) {
  const webcam = mine.videos.find(({ verdict }) => isWebcam(verdict));
  const sent = mine.videos.filter(
    ({ verdict }) => verdict !== null && verdict !== "none",
  ).length;
  const days = REGULAR_DAYS - mine.ratedDays;
  const videos = LOOKOUT_VIDEOS - sent;
  const badges = [
    {
      art: "webcam-maker",
      name: "Webcam maker",
      earned: webcam !== undefined,
      detail: webcam?.spot ?? "Add a webcam",
    },
    {
      art: "regular",
      name: "Regular",
      earned: days <= 0,
      detail:
        days <= 0
          ? `${mine.ratedDays} days rated`
          : `Rate ${days} ${mine.ratedDays ? "more " : ""}${more(days, "day")}`,
    },
    {
      art: "lookout",
      name: "Lookout",
      earned: videos <= 0,
      detail:
        videos <= 0
          ? `${sent} videos`
          : `Send ${videos} ${sent ? "more " : ""}${more(videos, "video")}`,
    },
  ];
  return (
    <Card>
      <section className={styles().card()} aria-label="Badges">
        <Heading>Badges</Heading>
        <ul className={styles().badges()}>
          {badges.map(({ art, name, earned, detail }) => {
            const s = styles({ earned });
            return (
              <li key={art} className={s.badge()} data-badge={art}>
                <img className={s.art()} src={`/badges/${art}.svg`} alt="" />
                <span className={s.badgeName()}>{name}</span>
                <span className={s.detail()}>{detail}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </Card>
  );
}

function Listed({ mine }: { mine: Earned }) {
  const s = styles();
  const earned = videoPoints(mine.videos.map(({ verdict }) => verdict));
  const rows: [string, string][] = [
    ...mine.videos.flatMap(({ spot, verdict }, i): [string, string][] =>
      verdict === "none"
        ? []
        : [
            [
              `${verdict === "conditions" ? "Video of the conditions" : "Webcam"}, ${spot}`,
              verdict === null ? "Being checked" : String(earned[i]),
            ],
          ],
    ),
    ...(mine.ratings
      ? [
          [
            `${mine.ratings} ${more(mine.ratings, "rating")} of the conditions`,
            String(mine.ratings * WORTH.rating),
          ] as [string, string],
        ]
      : []),
    ...(mine.activities
      ? [
          [
            `Activities saved on ${mine.activities} ${more(mine.activities, "day")}`,
            String(mine.activities * WORTH.activity),
          ] as [string, string],
        ]
      : []),
    ...(mine.comments
      ? [["Comments and upvotes", String(mine.comments)] as [string, string]]
      : []),
  ];
  return (
    <Card>
      <section className={s.card()} aria-label="What you have added">
        <Heading>What you have added</Heading>
        {rows.length ? (
          <ul className={s.list()}>
            {rows.map(([what, worth], i) => (
              <li key={i} className={s.row()}>
                {what}
                <span className={s.worth()}>{worth}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={s.quiet()}>Nothing yet</p>
        )}
      </section>
    </Card>
  );
}
