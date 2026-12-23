/**
 * A channel: its name and two counts, the one filter it has (its tags), and its
 * threads in the one order there is: pinned first, then most recent activity,
 * so a reply bumps a thread.
 */
import {
  BellPlus,
  BellRing,
  Compass,
  Lock,
  MessagesSquare,
  Tag,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSiteAuth } from "../../../shared/web/auth";
import { usePageTitle } from "../../../shared/web/usePageTitle";
import type { UserRole } from "../../../site/shared/types";
import { Button, Empty, Notice, Skeleton } from "../../../ui";
import { tv } from "../../../ui/tv";
import type { Channel as ChannelData } from "../../shared/types";
import { useApi } from "../api";
import { NewThread, NewThreadPill } from "../components/NewThreadDialog";
import { PageHead } from "../components/PageHead";
import { currentTag, TagPills } from "../components/TagPills";
import { ThreadList } from "../components/ThreadList";
import {
  findChannel,
  useThreadFeed,
  type ChannelsState,
  type FeedSource,
} from "../hooks";
import { TEAM_STARTS } from "../Rail";
import { NEW_THREAD, TAG, paths, routed } from "../router";
import * as forumCopy from "../../../copy/forum";
import { fill } from "../../../copy/fillNodes";
import { say } from "../../../copy/fill";

export const channelStyles = tv({
  slots: {
    // On a phone the head is the name and the follow: mockup 6b.
    aside: "max-rail:hidden",
    lede: "grid gap-1",
    // Who starts threads here, where it is only the team: at every width,
    // since the rail's lock is all a phone would otherwise have to go on.
    policy: "inline-flex items-center gap-1.5 text-body text-ink-muted",
    // "Follow" is said at every width, so it never reads as the header's
    // bell beside it; "channel" is the word a phone can do without.
    followWhat: "max-rail:sr-only",
    loading: "grid gap-3",
    short: "w-1/3",
    hidden: "sr-only",
  },
});

const grouped = new Intl.NumberFormat("en-IE");

/**
 * "412 threads · 640 followers": the two counters a channel keeps anyway.
 * Followers, not "following": beside a Follow button that reads as how many
 * the reader follows.
 */
export function countsLine(
  channel: Pick<ChannelData, "threadCount" | "followerCount">,
): string {
  const threads = channel.threadCount === 1 ? "thread" : "threads";
  const followers = channel.followerCount === 1 ? "follower" : "followers";
  return `${grouped.format(channel.threadCount)} ${threads} · ${grouped.format(channel.followerCount)} ${followers}`;
}

/**
 * Whether this reader is offered New thread here. An archived channel takes
 * none; a channel the site's team posts in offers it to them alone. A reader
 * who is signed out is offered it like a member: signing in comes first.
 */
export function canStartThread(
  channel: Pick<ChannelData, "postPolicy" | "status">,
  role: UserRole | null,
): boolean {
  if (channel.status !== "active") return false;
  return channel.postPolicy === "everyone" || role === "staff";
}

export interface ChannelProps {
  slug: string;
  channels: ChannelsState;
  /** The shell's `useChannels().reload`: a new thread changes a channel's counts. */
  onPosted: () => void;
  /** The member's role where it matters, from the shell's `useViewerRole`. */
  role: UserRole | null;
  pathname: string;
  search: URLSearchParams;
}

export function Channel({
  slug,
  channels,
  onPosted,
  role,
  pathname,
  search,
}: ChannelProps) {
  const styles = channelStyles();
  const listed = findChannel(channels, slug);
  usePageTitle(listed?.name ?? forumCopy.channel, forumCopy.community);

  if (channels.status === "loading")
    return (
      <div className={styles.loading()} aria-busy="true">
        <span className={styles.hidden()}>{forumCopy.loadingTheChannel}</span>
        <Skeleton className={styles.short()} />
        <Skeleton />
      </div>
    );
  // The rail beside this says what went wrong, and holds the way to try again.
  if (channels.status === "error")
    return (
      <Notice level="warn" title={forumCopy.thisChannelCouldNotBeLoaded}>
        {forumCopy.pressTryAgainInTheList}
      </Notice>
    );
  if (!listed)
    return (
      <Empty
        as="h1"
        title={forumCopy.thatChannelDoesNotExist}
        icon={<Compass size={24} strokeWidth={1.75} />}
        actions={
          <Button {...routed(paths.home())}>
            {forumCopy.backToTheCommunity}
          </Button>
        }
      >
        <p>{forumCopy.theLinkMayBeOldOr2}</p>
      </Empty>
    );
  return (
    <Listed
      key={listed.id}
      listed={listed}
      channels={channels}
      onPosted={onPosted}
      role={role}
      pathname={pathname}
      search={search}
    />
  );
}

function Listed({
  listed,
  channels,
  onPosted,
  role,
  pathname,
  search,
}: Omit<ChannelProps, "slug"> & { listed: ChannelData }) {
  const api = useApi();
  const auth = useSiteAuth();
  const styles = channelStyles();

  // Following answers with the channel as it now stands: that is kept over
  // the rail's copy, which would have to load everything again to catch up.
  const [followed, setFollowed] = useState<ChannelData | null>(null);
  const [following, setFollowing] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  useEffect(() => setFollowed(null), [listed]);
  const channel = followed ?? listed;

  const tag = currentTag(channel.tags, search.get(TAG));
  const tagId = tag?.id ?? null;
  const source = useMemo<FeedSource>(
    () => ({ kind: "channel", slug: channel.slug, tagId }),
    [channel.slug, tagId],
  );
  const feed = useThreadFeed(source);

  const canStart = auth.provider !== "none" && canStartThread(channel, role);
  const category =
    channels.status === "ready"
      ? channels.groups.find((group) =>
          group.channels.some((listed) => listed.id === channel.id),
        )?.category.name
      : undefined;

  const follow = async () => {
    // Signed out, following is what signing in is for.
    if (!auth.signedIn) return auth.signIn();
    setFollowing(true);
    setFailure(null);
    try {
      setFollowed(await api.followChannel(channel.slug, !channel.following));
    } catch (e) {
      setFailure(
        e instanceof Error ? e.message : forumCopy.thatDidNotWorkTryAgain,
      );
    } finally {
      setFollowing(false);
    }
  };

  return (
    <>
      <PageHead
        dateline={category}
        figures={countsLine(channel)}
        title={channel.name}
        lede={
          (channel.description || channel.postPolicy === "staff") && (
            <span className={styles.lede()}>
              {channel.description && (
                <span className={styles.aside()}>{channel.description}</span>
              )}
              {channel.postPolicy === "staff" && (
                <span className={styles.policy()}>
                  <Lock size={12} strokeWidth={1.75} aria-hidden="true" />
                  {fill(forumCopy.teamStartsAnyoneCanReply, {
                    teamStarts: TEAM_STARTS,
                  })}
                </span>
              )}
            </span>
          )
        }
        actions={
          auth.provider !== "none" && (
            <Button
              variant="outline"
              size="sm"
              pressed={Boolean(channel.following)}
              disabled={following || !auth.loaded}
              onClick={follow}
            >
              {channel.following ? (
                <BellRing size={15} strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <BellPlus size={15} strokeWidth={1.75} aria-hidden="true" />
              )}
              {/* Pressed says which; the words stay the same, as a toggle's do. */}
              <span>
                {forumCopy.follow}
                <span className={styles.followWhat()}>
                  {" "}
                  {forumCopy.channel2}
                </span>
              </span>
            </Button>
          )
        }
      />
      {failure && <Notice level="warn" alert title={failure} />}
      <TagPills slug={channel.slug} tags={channel.tags} current={tagId} />
      <ThreadList
        state={feed.state}
        subject={say(forumCopy.theThreadsInName, { name: channel.name })}
        showChannel={false}
        pinnedLines
        onRetry={feed.reload}
        onMore={feed.loadMore}
        empty={
          tag ? (
            <Empty
              title={say(forumCopy.noThreadsTaggedLabel, { label: tag.label })}
              icon={<Tag size={24} strokeWidth={1.75} />}
              actions={
                <Button {...routed(paths.channel(channel.slug))}>
                  {forumCopy.showEveryThread}
                </Button>
              }
            />
          ) : (
            <Empty
              title={forumCopy.noThreadsYet}
              icon={<MessagesSquare size={24} strokeWidth={1.75} />}
              actions={
                canStart && (
                  // Outlined: the view's filled New thread is the header's,
                  // or the floating one on a phone.
                  <Button {...routed(paths.newThread(channel.slug))}>
                    {forumCopy.startTheFirstOne}
                  </Button>
                )
              }
            >
              <p>
                {canStart
                  ? forumCopy.nobodyHasPostedHereYet
                  : forumCopy.whenTheSitesTeamPostsHere}
              </p>
            </Empty>
          )
        }
      />
      {/* While the dialog is up its Post thread is the filled one. */}
      {canStart && !search.has(NEW_THREAD) && (
        <NewThreadPill to={paths.newThread(channel.slug)} />
      )}
      {canStart && (
        <NewThread
          pathname={pathname}
          search={search}
          channel={channel}
          channels={
            channels.status === "ready"
              ? channels.groups.flatMap((group) => group.channels)
              : []
          }
          onPosted={onPosted}
        />
      )}
    </>
  );
}
