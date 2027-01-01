/**
 * What a rider has earned for helping, at /contributions, and how points
 * work, at /points: a bundle of its own in the spot pages' frame.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { CHART_HREF, POINTS_HREF } from "../../../force5/src/siteNav";
import {
  COMMENTS_A_DAY,
  isWebcam,
  LEVELS,
  levelOf,
  LOOKOUT_VIDEOS,
  REGULAR_DAYS,
  videoPoints,
  WORTH,
  type Contributions,
} from "../../../points/shared/types";
import { SiteAuthProvider, useSiteAuth } from "../../../shared/web/auth";
import { useFace } from "../../../shared/web/face";
import { FEATURES } from "../../../shared/web/features";
import { request, said } from "../../../shared/web/http";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { RiderSync } from "../../../shared/web/useRiderSync";
import {
  CONTRIBUTIONS_TITLE,
  POINTS_TITLE,
} from "../../../site/shared/pageTitle";
import {
  Avatar,
  Button,
  Card,
  Empty,
  Heading,
  LevelMark,
  Link,
  Skeleton,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { SpotFrame } from "../Frame";
import { ClimbBar, levelName, pointsWords } from "./ClimbBar";

const styles = tv({
  slots: {
    page: "mx-auto grid w-full max-w-page content-start gap-5 pt-7 pb-12 max-sm:pt-5",
    head: "flex items-center gap-5 pb-2",
    who: "grid min-w-0 gap-1",
    name: "flex flex-wrap items-center gap-x-3",
    quiet: "m-0 text-prose text-ink-muted",
    error: "m-0 text-body text-warn",
    gate: "flex flex-wrap items-center gap-3",
    card: "grid gap-5",
    badges: "m-0 grid list-none grid-cols-3 gap-3 p-0",
    badge: "grid content-start justify-items-center gap-0.5 text-center",
    art: "mb-2.5 size-21",
    badgeName: "text-body font-semibold",
    detail: "text-body text-ink-muted",
    list: "m-0 list-none p-0",
    row: "flex items-baseline justify-between gap-4 border-0 border-t border-line py-3 text-prose first:border-t-0",
    worth: "font-semibold tabular-nums",
    levels:
      "m-0 grid list-none grid-cols-2 gap-3.5 p-0 sm:grid-cols-3 wide:grid-cols-6",
    level: "grid h-full justify-items-start gap-1",
    mark: "mb-3 justify-self-center",
    ways: "m-0 grid list-none p-0",
    way: "grid grid-cols-4 items-baseline gap-x-4 gap-y-0.5 border-0 border-t border-line py-3 text-prose first:border-t-0 wide:grid-cols-5",
    what: "col-span-3 wide:col-span-2",
    pays: "text-right font-semibold tabular-nums wide:text-left",
    counts: "col-span-4 text-ink-2 max-wide:text-body wide:col-span-2",
  },
  variants: {
    earned: {
      false: { art: "opacity-40 grayscale", badgeName: "text-ink-muted" },
    },
  },
  defaultVariants: { earned: true },
});

export default function PointsApp() {
  const how = window.location.pathname.startsWith(POINTS_HREF);
  useExactTitle(how ? POINTS_TITLE : CONTRIBUTIONS_TITLE);
  return how ? (
    <SpotFrame back={CHART_HREF}>
      <HowPointsWork />
    </SpotFrame>
  ) : (
    <SiteAuthProvider home="/">
      <RiderSync />
      <Mine />
    </SiteAuthProvider>
  );
}

function Mine() {
  const auth = useSiteAuth();
  const face = useFace();
  const s = styles();
  const [mine, setMine] = useState<Contributions | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const session = useRef(auth);
  session.current = auth;
  const signedIn = auth.loaded && auth.signedIn;
  const load = useCallback(() => {
    setFailed(null);
    request<Contributions>(
      {
        prefix: "/api/points",
        subject: "Your contributions",
        getToken: () => session.current.getToken(),
      },
      "GET",
      "/me",
    ).then(setMine, (reason: unknown) => setFailed(said(reason)));
  }, []);
  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  if (auth.loaded && !auth.signedIn) {
    const none = auth.provider === "none";
    return (
      <SpotFrame back={CHART_HREF} bleed>
        <main>
          <Empty
            as="h1"
            wide
            title="Sign in to see your contributions"
            actions={
              <>
                <Button href={POINTS_HREF}>How points work</Button>
                <Button variant="primary" disabled={none} onClick={auth.signIn}>
                  Sign in
                </Button>
              </>
            }
          >
            {none && "You can’t sign in right now."}
          </Empty>
        </main>
      </SpotFrame>
    );
  }
  return (
    <SpotFrame back={CHART_HREF}>
      <main className={s.page()}>
        {failed !== null ? (
          <div className={s.gate()}>
            <p className={s.error()} role="alert">
              {failed}
            </p>
            <Button onClick={load}>Try again</Button>
          </div>
        ) : !mine || !face?.name ? (
          <div aria-busy="true" aria-label="Loading">
            <Skeleton className="w-64 max-w-full" />
          </div>
        ) : (
          <>
            <div className={s.head()}>
              <Avatar
                name={face.name}
                face={face.face}
                src={face.src}
                size="xl"
              />
              <div className={s.who()}>
                <Heading level="page">{face.name}</Heading>
                <p className={s.quiet()} data-points={mine.points}>
                  {levelName(levelOf(mine.points))}, {pointsWords(mine.points)}
                </p>
              </div>
            </div>
            <ClimbBar points={mine.points}>
              <Link href={POINTS_HREF}>How points work</Link>
            </ClimbBar>
            <Badges mine={mine} />
            <Listed mine={mine} />
          </>
        )}
      </main>
    </SpotFrame>
  );
}

const more = (n: number, what: string) => `${what}${n === 1 ? "" : "s"}`;

function Badges({ mine }: { mine: Contributions }) {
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

function Listed({ mine }: { mine: Contributions }) {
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
      <section className={s.card()} aria-label="Contributions">
        <Heading>Contributions</Heading>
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

const WAYS: readonly [string, number, string][] = [
  ["Leave a comment", WORTH.comment, `Up to ${COMMENTS_A_DAY} a day`],
  ["Somebody upvotes your comment", WORTH.upvote, "One for each person"],
  ...(FEATURES.sessions
    ? ([["Save an activity", WORTH.activity, "Once a day"]] satisfies [
        string,
        number,
        string,
      ][])
    : []),
  ["Rate the conditions", WORTH.rating, "Once a day at each spot"],
  [
    "Video of the conditions",
    WORTH.video.conditions,
    "With when and where you filmed it",
  ],
  ["Another webcam", WORTH.anotherWebcam, "Each one after your first"],
  [
    "Webcam on a grey day",
    WORTH.video["webcam-grey"],
    "Your first, under cloud",
  ],
  [
    "Add a webcam",
    WORTH.video.webcam,
    "Your first, level and wide, by day, nobody in it",
  ],
];

function HowPointsWork() {
  const s = styles();
  return (
    <main className={s.page()}>
      <Heading level="page">How points work</Heading>
      <ol className={s.levels()} aria-label="The levels">
        {LEVELS.map(({ level, from }) => (
          <li key={level}>
            <Card className={s.level()}>
              <LevelMark
                className={s.mark()}
                level={level}
                size={56}
                decorative
              />
              <strong>{levelName(level)}</strong>
              <span className={s.detail()}>
                {from ? pointsWords(from) : "When you join"}
              </span>
            </Card>
          </li>
        ))}
      </ol>
      <Card>
        <ul className={s.ways()} aria-label="What earns points">
          {WAYS.map(([what, points, counts]) => (
            <li key={what} className={s.way()}>
              <strong className={s.what()}>{what}</strong>
              <span className={s.pays()}>{points}</span>
              <span className={s.counts()}>{counts}</span>
            </li>
          ))}
        </ul>
      </Card>
      <p className={s.quiet()}>Videos count once we have checked them.</p>
    </main>
  );
}
