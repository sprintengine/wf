/**
 * What riders say about a thing on the site (a spot, an event, an activity,
 * something lost or found, a listing): a box to write in, then the comments,
 * newest first. Reading is open to everyone; writing takes a
 * sign-in, which the page loads when the reader asks for it. Everyone can
 * delete their own and report another's. The site's team can delete any, and
 * sees what has been reported here and elsewhere.
 */
import { ArrowUp, AtSign, Flag, Trash2 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type RefObject,
  useState,
  type FormEvent,
} from "react";
import type {
  Comment,
  CommentsOn,
  CommentsPage,
  Mentionable,
  MentionList,
} from "../shared/types";
import { isMadeUpName, type User } from "../../site/shared/types";
import type { SiteAuth } from "../../shared/web/auth";
import { request, type ApiSettings } from "../../shared/web/http";
import {
  Avatar,
  Button,
  ConfirmDialog,
  Dialog,
  Heading,
  LevelMark,
  Link,
  Pressable,
  Skeleton,
  Tag,
} from "../../ui";
import { tv } from "../../ui/tv";
import { sessionsApi } from "../../shared/web/sessionsApi";
import { staleMentions } from "../../shared/web/mentionList";
import { CommentWords } from "./CommentWords";
import { MentionBox, type MentionBoxHandle } from "./MentionBox";
import { EMPTY, written, type Draft } from "./draft";
import { NameDialog } from "./NameDialog";
import { commentWhen } from "./when";

const styles = tv({
  slots: {
    base: "grid max-w-form scroll-mt-32 gap-5 font-body",
    count: "font-normal text-ink-muted tabular-nums",
    form: "grid gap-2",
    bar: "flex items-center justify-between",
    gate: "flex flex-wrap items-center gap-3",
    list: "m-0 grid list-none gap-6 p-0",
    comment: "flex items-start gap-3",
    face: "shrink-0 rounded-full",
    column: "grid min-w-0 flex-1 gap-1",
    head: "flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1",
    name: "min-w-0 text-prose font-semibold wrap-anywhere text-ink",
    time: "text-body whitespace-nowrap text-ink-muted tabular-nums",
    body: "m-0 max-w-measure text-prose leading-normal wrap-anywhere whitespace-pre-wrap text-ink-2",
    acts: "flex shrink-0 items-center pointer-coarse:-my-1.5",
    votes:
      "grid min-h-touch min-w-9 shrink-0 place-content-center justify-items-center gap-0.5 rounded-control text-body font-semibold text-ink-muted tabular-nums aria-pressed:text-chart-magenta",
    quiet: "m-0 text-prose text-ink-muted",
    error: "m-0 text-body text-warn",
    team: "flex flex-wrap items-center gap-2 text-body text-ink-2",
  },
});

const said = (reason: unknown) =>
  reason instanceof Error ? reason.message : "That did not work. Try again.";

export interface CommentsProps {
  on: CommentsOn;
  /** Something to know before writing one. */
  note?: string;
  className?: string;
  /** Null until the page has loaded the sign-in. */
  auth: SiteAuth | null;
  /** The page is loading it, or has. */
  asked: boolean;
  /** Loads it. */
  onSignIn: () => void;
  now: number;
}

/** A comment with the reader's own vote on it, or without. */
const withVote = (comment: Comment, on: boolean): Comment =>
  Boolean(comment.upvoted) === on
    ? comment
    : {
        ...comment,
        upvoted: on,
        upvotes: (comment.upvotes ?? 0) + (on ? 1 : -1),
      };

/** What a dialog is asking about. */
type Asking = { what: "delete" | "report"; comment: Comment };

export default function Comments({
  on: { kind, id },
  note,
  className,
  auth,
  asked,
  onSignIn,
  now,
}: CommentsProps) {
  const s = styles();
  const path = `/${kind}/${id}`;
  const [page, setPage] = useState<CommentsPage | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const signedIn = Boolean(auth?.signedIn);
  const session = useRef(auth);
  session.current = auth;
  const api = useMemo<ApiSettings>(
    () => ({
      prefix: "/api/comments",
      subject: "Comments",
      getToken: async () => (await session.current?.getToken()) ?? null,
    }),
    [],
  );

  // Read again once it is known who is reading, for which of them are theirs.
  const reader = auth?.userId ?? null;
  const reading = useRef(0);
  const votes = useRef(new Map<string, boolean>());
  const load = useCallback(() => {
    const mine = ++reading.current;
    setFailed(null);
    request<CommentsPage>(api, "GET", path).then(
      (next) =>
        mine === reading.current &&
        // Read before a vote just given was counted, it would take it back.
        setPage({
          ...next,
          comments: next.comments.map((c) => {
            const on = votes.current.get(c.id);
            return on === undefined ? c : withVote(c, on);
          }),
        }),
      (reason: unknown) => mine === reading.current && setFailed(said(reason)),
    );
  }, [api, path]);
  useEffect(() => {
    votes.current.clear();
    load();
    return () => void reading.current++;
  }, [load, reader]);

  // A link to the comments (`#comments`), which were not there to scroll to
  // when the page opened.
  const section = useRef<HTMLElement>(null);
  const come = page !== null;
  useEffect(() => {
    if (come && window.location.hash === "#comments")
      section.current?.scrollIntoView();
  }, [come]);

  const more = () => {
    const last = page?.comments.at(-1);
    if (!last) return;
    const mine = reading.current;
    setLoadingMore(true);
    setFailed(null);
    request<CommentsPage>(api, "GET", `${path}?before=${last.id}`)
      .then(
        (next) =>
          mine === reading.current &&
          setPage(
            (was) =>
              was && { ...next, comments: [...was.comments, ...next.comments] },
          ),
        (reason: unknown) =>
          mine === reading.current && setFailed(said(reason)),
      )
      .finally(() => setLoadingMore(false));
  };

  const post = async (body: string) => {
    const comment = await request<Comment>(api, "POST", path, { body });
    // The first page may not have come, or may have failed: read it then.
    if (!page) return load();
    setPage(
      (was) =>
        was && {
          ...was,
          count: was.count + 1,
          comments: [comment, ...was.comments],
        },
    );
  };

  const answer = async ({ what, comment }: Asking) => {
    if (what === "report")
      return request<void>(api, "POST", `/${comment.id}/report`);
    await request<void>(api, "DELETE", `/${comment.id}`);
    setPage(
      (was) =>
        was && {
          ...was,
          count: was.count - 1,
          comments: was.comments.filter((c) => c.id !== comment.id),
        },
    );
  };

  const upvote = (comment: Comment) => {
    const { id, upvoted } = comment;
    const set = (on: boolean) => {
      votes.current.set(id, on);
      setPage(
        (was) =>
          was && {
            ...was,
            comments: was.comments.map((c) =>
              c.id === id ? withVote(c, on) : c,
            ),
          },
      );
    };
    setFailed(null);
    set(!upvoted);
    request<void>(api, upvoted ? "DELETE" : "PUT", `/${id}/upvote`).catch(
      (reason: unknown) => {
        set(Boolean(upvoted));
        setFailed(said(reason));
      },
    );
  };

  const keep = (comment: Comment) => {
    setFailed(null);
    request<void>(api, "DELETE", `/${comment.id}/reports`).then(
      load,
      (reason: unknown) => setFailed(said(reason)),
    );
  };

  /** Whoever else has written here, each by the latest of theirs. */
  const authors = useMemo(() => {
    const others = new Map<string, Mentionable>();
    for (const { id, author, mine } of page?.comments ?? [])
      if (!mine && !others.has(author.displayName))
        others.set(author.displayName, {
          kind: "authors",
          id,
          name: author.displayName,
        });
    return [...others.values()];
  }, [page]);
  const fetchList = useCallback(
    () => request<MentionList>(api, "GET", "/mentions"),
    [api],
  );

  const elsewhere = page?.reported ?? [];
  const box = useRef<MentionBoxHandle>(null);

  return (
    <section
      ref={section}
      className={s.base({ className })}
      aria-label="Comments"
      data-comments
    >
      <Heading id="comments">
        Comments
        {page && <span className={s.count()}> {page.count}</span>}
      </Heading>
      {elsewhere.length > 0 && (
        <div className={s.team()} data-reported-elsewhere>
          <span>Reported elsewhere</span>
          {elsewhere.map((r) => (
            <Button key={r.href} size="sm" href={r.href}>
              {r.name} ({r.count})
            </Button>
          ))}
        </div>
      )}
      {note && <p className={s.quiet()}>{note}</p>}
      {signedIn ? (
        <Composer
          box={box}
          auth={auth!}
          authors={authors}
          fetchList={fetchList}
          onPost={post}
          onRenamed={load}
        />
      ) : (
        <SignIn auth={auth} asked={asked} onSignIn={onSignIn} />
      )}
      {page === null && failed === null && (
        <div aria-busy="true" aria-label="Loading the comments">
          <Skeleton className="w-64 max-w-full" />
        </div>
      )}
      {page && page.comments.length > 0 && (
        <ul className={s.list()}>
          {page.comments.map((comment) => (
            <OneComment
              key={comment.id}
              comment={comment}
              now={now}
              signedIn={signedIn}
              onAsk={(what) => setAsking({ what, comment })}
              onKeep={() => keep(comment)}
              onUpvote={() => upvote(comment)}
              onReply={() =>
                box.current?.reply({
                  kind: "authors",
                  id: comment.id,
                  name: comment.author.displayName,
                })
              }
            />
          ))}
        </ul>
      )}
      {page && page.comments.length === 0 && (
        <p className={s.quiet()}>No comments yet</p>
      )}
      {failed !== null && (
        <div className={s.gate()}>
          <p className={s.error()} role="alert">
            {failed}
          </p>
          {page === null && <Button onClick={load}>Try again</Button>}
        </div>
      )}
      {page?.more && (
        <div>
          <Button disabled={loadingMore} onClick={more}>
            {loadingMore ? "Loading…" : "Show older comments"}
          </Button>
        </div>
      )}
      <Ask asking={asking} onAnswer={answer} onClose={() => setAsking(null)} />
    </section>
  );
}

/** Signed out: the way in, which opens as soon as the sign-in has loaded. */
function SignIn({
  auth,
  asked,
  onSignIn,
}: Pick<CommentsProps, "auth" | "asked" | "onSignIn">) {
  const s = styles();
  const [pressed, setPressed] = useState(false);
  const none = auth?.provider === "none";
  useEffect(() => {
    if (!pressed || !auth?.loaded) return;
    setPressed(false);
    if (auth.signedIn) return;
    // The sign-in comes back to the page's address: to here on it.
    window.history.replaceState(window.history.state, "", "#comments");
    auth.signIn();
  }, [pressed, auth]);
  const waiting = asked && !auth?.loaded;
  // Not known yet whether they are signed in: nothing asks them to be.
  if (waiting && !pressed)
    return (
      <div aria-busy="true" aria-label="Loading">
        <Skeleton className="w-64 max-w-full" />
      </div>
    );
  return (
    <div className={s.gate()}>
      <Button
        disabled={none || waiting}
        onClick={() => {
          setPressed(true);
          onSignIn();
        }}
      >
        Sign in to comment
      </Button>
      {none && <span className={s.quiet()}>You can’t sign in right now</span>}
    </div>
  );
}

/** Whether they have said on this device that they'll go without a nickname. */
const ASKED_KEY = "wingfoil:nickname-skipped";
const askedForName = () => {
  try {
    return localStorage.getItem(ASKED_KEY) !== null;
  } catch {
    return false;
  }
};
const keepAskedForName = () => {
  try {
    localStorage.setItem(ASKED_KEY, "1");
  } catch {
    // They are asked again the next time.
  }
};

/**
 * The box to write in. A nickname is asked for once there is something to put
 * it beside, and so is publishing an activity that only its rider can see.
 */
function Composer({
  box,
  auth,
  authors,
  fetchList,
  onPost,
  onRenamed,
}: {
  box: RefObject<MentionBoxHandle | null>;
  auth: SiteAuth;
  authors: readonly Mentionable[];
  fetchList: () => Promise<MentionList>;
  onPost: (body: string) => Promise<void>;
  onRenamed: () => void;
}) {
  const s = styles();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [naming, setNaming] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const hidden = [
    ...new Map(
      draft.picked
        .filter(({ item }) => item.hidden)
        .map(({ item }) => [item.id, item]),
    ).values(),
  ];

  const send = () => {
    setBusy(true);
    setError(null);
    return onPost(written(draft).trim())
      .then(
        () => setDraft(EMPTY),
        (reason: unknown) => {
          // What was picked may have gone since the list was kept.
          if (draft.picked.length) staleMentions();
          setError(said(reason));
        },
      )
      .finally(() => setBusy(false));
  };
  const nameThenSend = async () => {
    if (!askedForName()) {
      setBusy(true);
      const nameless = await request<User>(
        { prefix: "/api", subject: "Your account", getToken: auth.getToken },
        "GET",
        "/me",
      ).then(
        (me) => isMadeUpName(me.displayName),
        // The post itself says what is wrong.
        () => false,
      );
      if (nameless) {
        setBusy(false);
        setNaming(true);
        return;
      }
    }
    void send();
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.text.trim() || busy) return;
    setError(null);
    if (hidden.length) setPublishing(true);
    else void nameThenSend();
  };
  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      const api = sessionsApi(auth.getToken);
      for (const { id } of hidden) await api.change(id, { published: true });
    } catch (reason) {
      setBusy(false);
      setError(said(reason));
      return;
    }
    setPublishing(false);
    setDraft((was) => ({
      ...was,
      picked: was.picked.map((p) => ({
        ...p,
        item: { ...p.item, hidden: false },
      })),
    }));
    await nameThenSend();
  };

  const problem = error && (
    <p className={s.error()} role="alert">
      {error}
    </p>
  );
  return (
    <>
      <form className={s.form()} aria-label="Comment" onSubmit={submit}>
        <MentionBox
          ref={box}
          draft={draft}
          onChange={setDraft}
          busy={busy}
          userId={auth.userId ?? ""}
          authors={authors}
          fetchList={fetchList}
        />
        {!publishing && problem}
        <div className={s.bar()}>
          <Button
            variant="quiet"
            icon
            className="-ml-3"
            aria-label="Mention something"
            title="Mention"
            disabled={busy}
            onClick={() => box.current?.start()}
          >
            <AtSign size={18} strokeWidth={1.75} aria-hidden="true" />
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={busy || !draft.text.trim()}
          >
            {busy ? "Posting…" : "Post comment"}
          </Button>
        </div>
      </form>
      <Dialog
        open={publishing}
        title={
          hidden.length > 1
            ? "Publish these activities?"
            : "Publish this activity?"
        }
        busy={busy}
        onClose={() => {
          setPublishing(false);
          setError(null);
        }}
        actions={
          <>
            <Button disabled={busy} onClick={() => setPublishing(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => void publish()}
            >
              {busy ? "Posting…" : "Publish and post"}
            </Button>
          </>
        }
      >
        <p className="m-0">
          Only you can see {hidden.map(({ name }) => name).join(" and ")}.
          Publishing puts {hidden.length > 1 ? "them" : "it"} on your profile
          and the leaderboards.
        </p>
        {problem}
      </Dialog>
      <NameDialog
        open={naming}
        auth={auth}
        // Their earlier comments take the name too.
        onSaved={() => void send().then(onRenamed)}
        onSkip={() => {
          keepAskedForName();
          setNaming(false);
          void send();
        }}
        onClose={() => setNaming(false)}
      />
    </>
  );
}

function OneComment({
  comment,
  now,
  signedIn,
  onAsk,
  onKeep,
  onUpvote,
  onReply,
}: {
  comment: Comment;
  now: number;
  signedIn: boolean;
  onAsk: (what: Asking["what"]) => void;
  onKeep: () => void;
  onUpvote: () => void;
  onReply: () => void;
}) {
  const s = styles();
  const { author, mine, reports, upvotes, upvoted } = comment;
  // Only the site's team is told how many reports there are.
  const team = reports !== undefined;
  const picture = (
    <Avatar
      name={author.displayName}
      face={author.face}
      src={author.avatarUrl}
      size="sm"
      online={author.online}
    />
  );
  const name = (
    <>
      {author.displayName}
      {author.online && <span className="sr-only">, online now</span>}
    </>
  );
  return (
    <li className={s.comment()} data-comment={comment.id}>
      {author.href ? (
        // The name beside it is the same link, and the one that is read out.
        <a
          className={s.face()}
          href={author.href}
          tabIndex={-1}
          aria-hidden="true"
        >
          {picture}
        </a>
      ) : (
        picture
      )}
      <div className={s.column()}>
        <div className={s.head()}>
          {author.href ? (
            <Link plain className={s.name()} href={author.href}>
              {name}
            </Link>
          ) : (
            <span className={s.name()}>{name}</span>
          )}
          {author.level && <LevelMark level={author.level} size={18} />}
          {author.staff && <Tag>Team</Tag>}
          <time className={s.time()} dateTime={comment.createdAt}>
            {commentWhen(Date.parse(comment.createdAt), now)}
          </time>
        </div>
        <p className={s.body()}>
          <CommentWords body={comment.body} mentions={comment.mentions} />
        </p>
        {signedIn && !mine && (
          <div>
            <Button
              variant="quiet"
              size="sm"
              className="-ml-3"
              aria-label={`Reply to ${author.displayName}`}
              onClick={onReply}
            >
              Reply
            </Button>
          </div>
        )}
        {reports ? (
          <div className={s.team()}>
            <span>
              {reports === 1 ? "Reported once" : `Reported ${reports} times`}
            </span>
            <Button size="sm" onClick={onKeep}>
              Keep comment
            </Button>
          </div>
        ) : null}
      </div>
      {signedIn && (
        <div className={s.acts()}>
          {!mine && !team && (
            <Button
              variant="quiet"
              size="sm"
              icon
              aria-label={`Report ${author.displayName}’s comment`}
              title="Report"
              onClick={() => onAsk("report")}
            >
              <Flag size={15} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          )}
          {(mine || team) && (
            <Button
              variant="quiet"
              size="sm"
              icon
              aria-label={
                mine
                  ? "Delete your comment"
                  : `Delete ${author.displayName}’s comment`
              }
              title="Delete"
              onClick={() => onAsk("delete")}
            >
              <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
      {upvotes !== undefined &&
        (signedIn && !mine ? (
          <Pressable
            className={s.votes()}
            aria-label={`Upvote ${author.displayName}’s comment, ${upvotes} so far`}
            aria-pressed={Boolean(upvoted)}
            title="Upvote"
            onClick={onUpvote}
          >
            <ArrowUp size={18} strokeWidth={1.75} aria-hidden="true" />
            {upvotes}
          </Pressable>
        ) : (
          upvotes > 0 && (
            <span
              className={s.votes()}
              role="img"
              aria-label={upvotes === 1 ? "1 upvote" : `${upvotes} upvotes`}
            >
              <ArrowUp size={18} strokeWidth={1.75} aria-hidden="true" />
              {upvotes}
            </span>
          )
        ))}
    </li>
  );
}

/** Are you sure, for a delete and for a report. */
function Ask({
  asking,
  onAnswer,
  onClose,
}: {
  asking: Asking | null;
  onAnswer: (asking: Asking) => Promise<void>;
  onClose: () => void;
}) {
  const s = styles();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [asking]);
  const answer = () => {
    if (!asking) return;
    setBusy(true);
    setError(null);
    onAnswer(asking)
      .then(onClose, (reason: unknown) => setError(said(reason)))
      .finally(() => setBusy(false));
  };
  const problem = error && (
    <p className={s.error()} role="alert">
      {error}
    </p>
  );
  return (
    <>
      <ConfirmDialog
        open={asking?.what === "delete"}
        title="Delete this comment?"
        confirmLabel="Delete"
        busy={busy}
        onConfirm={answer}
        onCancel={onClose}
      >
        <p className="m-0">You can’t undo this.</p>
        {problem}
      </ConfirmDialog>
      <Dialog
        open={asking?.what === "report"}
        title="Report this comment?"
        busy={busy}
        onClose={onClose}
        actions={
          <>
            <Button disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" disabled={busy} onClick={answer}>
              {busy ? "Sending…" : "Report"}
            </Button>
          </>
        }
      >
        <p className="m-0">Only the site’s team sees it.</p>
        {problem}
      </Dialog>
    </>
  );
}
