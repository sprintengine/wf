/**
 * A rider's account: who they are, their activities, events, friends and what
 * they have added, then every setting, with the list of them down the left
 * (ui/ListPage.tsx). On a phone the list is the first screen and a part the
 * next. Each part has an address of its own, the one it had while it was a
 * page or a dialog alone: /dashboard, /friends, /contributions, /settings#wind.
 *
 * The settings work signed in or not; the rest ask for a sign-in in their
 * place beside the list. Where nothing can be signed in to, the settings are
 * the whole of it.
 *
 * It is drawn over the map (src/PagesOverMap.tsx), and stays as it is from one
 * part to the next.
 */
import { Bell, CalendarDays, Lock, Sun, UserRound } from "lucide-react";
import { Suspense, lazy, useCallback, type ReactNode } from "react";
import {
  ACCOUNT_HREF,
  CHART_HREF,
  CONTRIBUTIONS_HREF,
  DASHBOARD_HREF,
  FRIENDS_HREF,
  POINTS_HREF,
  SETTINGS_HREF,
  accountHref,
  accountPartHref,
  friendFromSearch,
  isFriendsPath,
  isSettingsPath,
  settingsHref,
} from "../force5/src/siteNav";
import { ChartGlyph } from "../shared/web/ChartGlyph";
import { FEATURES } from "../shared/web/features";
import {
  arrow,
  beacon,
  compass,
  friends,
  model,
  ruler,
  track,
  wind,
  type GlyphDef,
} from "../shared/web/glyphSet";
import { useExactTitle } from "../shared/web/usePageTitle";
import {
  ACCOUNT_TITLE,
  CONTRIBUTIONS_TITLE,
  DASHBOARD_TITLE,
  FRIENDS_TITLE,
  SETTINGS_TITLE,
  YOUR_EVENTS_TITLE,
} from "../site/shared/pageTitle";
import { SpotFrame } from "../spot/web/Frame";
import {
  useLoaded,
  useReader,
  type Reader,
} from "../spot/web/riders/useSessions";
import { Button } from "../ui/Button";
import { Empty } from "../ui/Empty";
import { ListPage, type ListPageGroup } from "../ui/ListPage";
import { Skeleton } from "../ui/Skeleton";
import {
  SETTING_KEYS,
  SettingPart,
  settingOf,
  settingTitle,
  useSettings,
  type SettingKey,
} from "./SettingsParts";

const AccountRider = lazy(() => import("../shared/web/AccountRider"));
const General = lazy(() => import("../spot/web/account/General"));
const YourEvents = lazy(() => import("../spot/web/account/YourEvents"));
const Contributions = lazy(() => import("../spot/web/points/Contributions"));
const RiderPage = lazy(() =>
  import("../spot/web/riders/RiderPage").then((page) => ({
    default: page.RiderPage,
  })),
);
const FriendsPage = lazy(() =>
  import("../spot/web/riders/FriendsPage").then((page) => ({
    default: page.FriendsPage,
  })),
);

const GLYPH = 18;
const glyph = (def: GlyphDef) => <ChartGlyph glyph={def} size={GLYPH} />;
const LINE = { size: GLYPH, strokeWidth: 1.75, "aria-hidden": true } as const;

type OwnPart =
  "general" | "activities" | "events" | "friends" | "contributions";

const OWN: Record<
  OwnPart,
  { name: string; glyph: ReactNode; href: string; on: boolean }
> = {
  general: {
    name: "General",
    glyph: <UserRound {...LINE} />,
    href: accountPartHref("general"),
    on: true,
  },
  activities: {
    name: "Activities",
    glyph: glyph(track),
    href: DASHBOARD_HREF,
    on: FEATURES.sessions,
  },
  events: {
    name: "Events",
    glyph: <CalendarDays {...LINE} />,
    href: accountPartHref("events"),
    on: FEATURES.events,
  },
  friends: {
    name: "Friends",
    glyph: glyph(friends),
    href: FRIENDS_HREF,
    on: FEATURES.sessions,
  },
  contributions: {
    name: "Contributions",
    glyph: glyph(beacon),
    href: CONTRIBUTIONS_HREF,
    on: FEATURES.points,
  },
};
const OWN_PARTS = (Object.keys(OWN) as OwnPart[]).filter((id) => OWN[id].on);

/** The tab's name, signed in or not, and on a phone's list as well. */
const TITLE: Record<OwnPart, string> = {
  general: ACCOUNT_TITLE,
  activities: DASHBOARD_TITLE,
  events: YOUR_EVENTS_TITLE,
  friends: FRIENDS_TITLE,
  contributions: CONTRIBUTIONS_TITLE,
};

const SETTING_GLYPH: Record<SettingKey, ReactNode> = {
  wind: glyph(wind),
  shore: glyph(compass),
  upwind: glyph(arrow),
  forecast: glyph(model),
  units: glyph(ruler),
  about: <Sun {...LINE} />,
  notifications: <Bell {...LINE} />,
  privacy: <Lock {...LINE} />,
};

/** Whether there is anything to sign in to. */
const hasAccount = accountHref(FEATURES) !== null;

/** The part an address names, or null for the list. */
function partOf({ pathname, hash }: URL): OwnPart | SettingKey | null {
  if (isSettingsPath(pathname)) return settingOf(hash);
  return (
    OWN_PARTS.find((id) =>
      OWN[id].href.includes("#")
        ? OWN[id].href === pathname.replace(/\/$/, "") + hash
        : pathname.startsWith(OWN[id].href),
    ) ?? null
  );
}

const isSetting = (part: string): part is SettingKey =>
  (SETTING_KEYS as readonly string[]).includes(part);

export default function AccountPages({ at }: { at: string }) {
  const settings = useSettings();
  const url = new URL(at, window.location.origin);
  const named = partOf(url);
  useExactTitle(
    isSettingsPath(url.pathname)
      ? SETTINGS_TITLE
      : TITLE[(named as OwnPart | null) ?? "general"],
  );
  // The account itself finds out at once who is signed in; a list of friends or
  // activities, often opened from somebody's link, waits to be asked.
  const reader = useReader(
    named !== null && ["general", "events", "contributions"].includes(named),
  );
  const groups: ListPageGroup[] = [
    ...(hasAccount
      ? [{ rows: OWN_PARTS.map((id) => ({ id, ...OWN[id] })) }]
      : []),
    {
      name: hasAccount ? "Settings" : undefined,
      rows: SETTING_KEYS.map((key) => ({
        id: key,
        name: settingTitle(key),
        glyph: SETTING_GLYPH[key],
        href: settingsHref(key),
        value: settings.values[key],
      })),
    },
  ];
  return (
    <SpotFrame back={CHART_HREF}>
      <ListPage
        title={hasAccount ? "Your account" : "Settings"}
        home={hasAccount ? ACCOUNT_HREF : SETTINGS_HREF}
        groups={groups}
        named={named}
        first={
          hasAccount && !isSettingsPath(url.pathname)
            ? "general"
            : SETTING_KEYS[0]
        }
      >
        {(part) => (
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            {isSetting(part) ? (
              <SettingPart part={part} settings={settings} reader={reader} />
            ) : reader.signedIn === false ? (
              <SignIn part={part as OwnPart} reader={reader} url={url} />
            ) : part === "general" ? (
              <General />
            ) : part === "activities" ? (
              // One opened by its address is open as the page is drawn.
              <RiderPage key={url.search} reader={reader} handle={null} />
            ) : part === "events" ? (
              <YourEvents reader={reader} />
            ) : part === "friends" ? (
              <FriendsPage
                key={url.search}
                reader={reader}
                code={friendFromSearch(url.search)}
              />
            ) : (
              <Contributions reader={reader} />
            )}
          </Suspense>
        )}
      </ListPage>
      {reader.asked && (
        <Suspense fallback={null}>
          <AccountRider />
        </Suspense>
      )}
    </SpotFrame>
  );
}

const SIGN_IN: Record<OwnPart, string> = {
  general: "Sign in to see your account",
  activities: "Every activity in one place",
  events: "Sign in to see your events",
  friends: "Sign in to add friends",
  contributions: "Sign in to see your contributions",
};

/** In a part's place, for whoever is not signed in. */
function SignIn({
  part,
  reader,
  url,
}: {
  part: OwnPart;
  reader: Reader;
  url: URL;
}) {
  const code = isFriendsPath(url.pathname)
    ? friendFromSearch(url.search)
    : null;
  // Whose link was opened.
  const invite = useCallback(
    () => reader.friends.invite(code!),
    [reader.friends, code],
  );
  const { loaded: from } = useLoaded(code ? invite : null);
  return (
    <Empty
      as="h1"
      title={
        code && from.state === "ready"
          ? `Sign in to add ${from.value.name}`
          : SIGN_IN[part]
      }
      actions={
        <>
          {part === "contributions" && (
            <Button href={POINTS_HREF}>How points work</Button>
          )}
          <Button
            variant="primary"
            disabled={reader.none}
            onClick={reader.signIn}
          >
            Sign in
          </Button>
        </>
      }
    >
      {reader.none && "You can’t sign in right now."}
    </Empty>
  );
}
