/**
 * Friends, at /friends: those the reader has added, by name, each a way to
 * their page; who has added them; a search by nickname or by a whole email;
 * and the reader's own link, for somebody who is not on the site yet.
 * `/friends?add=<code>` is such a link, opened: whose it is stands first.
 */
import { X } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { friendHref, riderHref } from "../../../force5/src/siteNav";
import {
  isEmail,
  type Found,
  type FriendSettings,
  type Friends,
  type Invite,
  type Person,
} from "../../../friends/shared/types";
import { said } from "../../../shared/web/http";
import { ShareDialog } from "../../../shared/web/ShareDialog";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { FRIENDS_TITLE } from "../../../site/shared/pageTitle";
import {
  Avatar,
  Button,
  Empty,
  Heading,
  Link,
  Notice,
  Row,
  Rows,
  SearchField,
  Skeleton,
  SwitchRow,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { useLoaded, type Reader } from "./useSessions";

const styles = tv({
  slots: {
    main: "mx-auto grid w-full max-w-page content-start gap-7 pt-7 pb-14 max-sm:gap-6 max-sm:pt-5",
    // One column on a phone, where the search comes before the friends and the
    // rest after them.
    columns: "grid gap-x-10 gap-y-7 rail:grid-cols-detail",
    side: "contents rail:order-2 rail:grid rail:min-w-0 rail:content-start rail:gap-7",
    part: "grid min-w-0 content-start gap-4",
    count: "font-normal text-ink-muted",
    none: "m-0 text-prose text-ink-2",
  },
});

const SETTINGS = [
  ["byEmail", "Riders with your email can find you"],
  ["showOnline", "Riders can see when you’re online"],
] as const satisfies readonly (readonly [keyof FriendSettings, string])[];

/** How long the typing has to stop for before it is searched for. */
const TYPED_MS = 250;

const face = ({ name, face, online }: Person) => (
  <Avatar name={name} face={face} online={online} />
);

export function FriendsPage({
  reader,
  code,
}: {
  reader: Reader;
  /** Of the link that was opened. */
  code: string | null;
}) {
  const s = styles();
  const { friends: api, signedIn } = reader;
  useExactTitle(FRIENDS_TITLE);
  const read = useCallback(() => api.mine(), [api]);
  const { loaded, again, set } = useLoaded(signedIn ? read : null);
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const searching = query.trim() !== "";

  const run = async (work: () => Promise<void>) => {
    setFailed(null);
    try {
      await work();
    } catch (reason) {
      setFailed(said(reason));
    }
  };

  if (loaded.state === "failed")
    return (
      <main className={s.main()}>
        <Empty
          as="h1"
          title="Your friends could not be loaded"
          alert
          actions={<Button onClick={again}>Try again</Button>}
        >
          {loaded.message}
        </Empty>
      </main>
    );
  if (loaded.state === "loading")
    return (
      <main className={s.main()} aria-busy="true" aria-label="Loading">
        <Skeleton className="h-8 w-48 max-w-full" />
        <Skeleton className="h-64 w-full" />
      </main>
    );
  const mine = loaded.value;
  const { friends, addedYou } = mine;

  const change = (to: Partial<FriendSettings>) =>
    void run(async () => {
      set({ ...mine, ...to });
      try {
        await api.change(to);
      } catch (reason) {
        set(mine);
        throw reason;
      }
    });

  return (
    <main className={s.main()}>
      <Heading level="page">Friends</Heading>
      {code && code !== mine.code && (
        <Invited reader={reader} code={code} run={run} onAdded={again} />
      )}
      {failed && <Notice level="warn" alert title={failed} />}
      <div className={s.columns()}>
        <div className={s.side()}>
          <section className={s.part({ className: "max-rail:order-1" })}>
            <Heading className="max-rail:sr-only">Find riders</Heading>
            <SearchField
              size="lg"
              aria-label="Search by nickname or email"
              placeholder="Search by nickname or email"
              value={query}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              onChange={(event) => setQuery(event.target.value)}
            />
            {searching && (
              <Results
                reader={reader}
                query={query.trim()}
                run={run}
                onAdded={again}
              />
            )}
          </section>
          {addedYou.length > 0 && !searching && (
            <section
              className={s.part({ className: "max-rail:order-2" })}
              data-added-you
            >
              <Heading>Added you</Heading>
              <Rows>
                {addedYou.map((person) => (
                  <Row
                    key={person.handle}
                    inList
                    lead={face(person)}
                    title={<ToPage person={person} />}
                    end={
                      <>
                        <Button
                          size="sm"
                          aria-label={`Add ${person.name} back`}
                          onClick={() =>
                            void run(async () => {
                              await api.add(person.handle);
                              again();
                            })
                          }
                        >
                          Add back
                        </Button>
                        <Button
                          icon
                          size="sm"
                          variant="quiet"
                          aria-label={`Leave out ${person.name}`}
                          title="Leave out"
                          onClick={() =>
                            void run(async () => {
                              await api.ignore(person.handle);
                              set({
                                ...mine,
                                addedYou: addedYou.filter((p) => p !== person),
                              });
                            })
                          }
                        >
                          <X size={16} strokeWidth={1.75} aria-hidden="true" />
                        </Button>
                      </>
                    }
                  />
                ))}
              </Rows>
            </section>
          )}
          <div className={s.part({ className: "max-rail:order-4" })}>
            <Rows>
              <Row
                inList
                onClick={() => setSending(true)}
                title={
                  searching
                    ? "Can’t find them? Send your link"
                    : "Send a friend your link"
                }
                detail="They open it and add you"
                chevron
              />
              {SETTINGS.map(([setting, title]) => (
                <li key={setting}>
                  <SwitchRow
                    title={title}
                    checked={mine[setting]}
                    onChange={(on) => change({ [setting]: on })}
                  />
                </li>
              ))}
            </Rows>
          </div>
        </div>
        <section
          // A search on a phone has the page to itself.
          className={s.part({
            className: [
              "max-rail:order-3",
              searching ? "max-rail:hidden" : undefined,
            ],
          })}
          data-friends
        >
          {friends.length ? (
            <>
              <Heading>
                Your friends <span className={s.count()}>{friends.length}</span>
              </Heading>
              <Rows>
                {friends.map((person) => (
                  <Row
                    key={person.handle}
                    inList
                    href={riderHref(person.handle)}
                    lead={face(person)}
                    title={
                      <>
                        {person.name}
                        {person.online && (
                          <span className="sr-only">, online now</span>
                        )}
                      </>
                    }
                    chevron
                  />
                ))}
              </Rows>
            </>
          ) : (
            <Empty title="No friends yet" />
          )}
        </section>
      </div>
      <SendLink
        open={sending}
        friends={mine}
        onClose={() => setSending(false)}
      />
    </main>
  );
}

const ToPage = ({ person }: { person: Person }) => (
  <Link plain href={riderHref(person.handle)}>
    {person.name}
  </Link>
);

/** Whoever sent the link that was opened. */
function Invited({
  reader,
  code,
  run,
  onAdded,
}: {
  reader: Reader;
  code: string;
  run: (work: () => Promise<void>) => Promise<void>;
  onAdded: () => void;
}) {
  const { friends: api } = reader;
  const read = useCallback(() => api.invite(code), [api, code]);
  const { loaded, set } = useLoaded<Invite>(read);
  if (loaded.state === "loading") return null;
  if (loaded.state === "failed")
    return <Notice level="warn" title={loaded.message} />;
  const them = loaded.value;
  return (
    <Rows as="div" data-invite>
      <Row
        lead={face(them)}
        title={them.added ? <ToPage person={them} /> : them.name}
        end={
          them.added ? (
            "Added"
          ) : (
            <Button
              variant="primary"
              onClick={() =>
                void run(async () => {
                  await api.add(them.handle, { code });
                  set({ ...them, added: true });
                  onAdded();
                })
              }
            >
              Add friend
            </Button>
          )
        }
      />
    </Rows>
  );
}

function Results({
  reader,
  query,
  run,
  onAdded,
}: {
  reader: Reader;
  query: string;
  run: (work: () => Promise<void>) => Promise<void>;
  onAdded: () => void;
}) {
  const s = styles();
  const { friends: api } = reader;
  // An address is only searched for once it is whole.
  const half = query.includes("@") && !isEmail(query);
  const [typed, setTyped] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setTyped(query), TYPED_MS);
    return () => window.clearTimeout(timer);
  }, [query]);
  const read = useCallback(
    () => (typed === null || half ? Promise.resolve([]) : api.find(typed)),
    [api, typed, half],
  );
  const { loaded, set } = useLoaded<Found[]>(typed === null ? null : read);
  let shown: ReactNode = null;
  if (loaded.state === "failed")
    shown = <Notice level="warn" alert title={loaded.message} />;
  else if (loaded.state === "ready" && loaded.value.length)
    shown = (
      <Rows data-found>
        {loaded.value.map((person) => (
          <Row
            key={person.handle}
            inList
            lead={face(person)}
            title={
              person.added || person.spot ? (
                <ToPage person={person} />
              ) : (
                person.name
              )
            }
            detail={person.spot && `Last rode ${person.spot}`}
            end={
              person.added ? (
                "Added"
              ) : (
                <Button
                  size="sm"
                  aria-label={`Add ${person.name}`}
                  onClick={() =>
                    void run(async () => {
                      await api.add(
                        person.handle,
                        typed && isEmail(typed) ? { email: typed } : {},
                      );
                      set(
                        loaded.value.map((was) =>
                          was === person ? { ...was, added: true } : was,
                        ),
                      );
                      onAdded();
                    })
                  }
                >
                  Add
                </Button>
              )
            }
          />
        ))}
      </Rows>
    );
  else if (loaded.state === "ready" && !half && typed === query)
    shown = (
      <p className={s.none()}>
        {isEmail(query)
          ? "Nobody found by that email"
          : "Nobody found by that nickname"}
      </p>
    );
  return <div aria-live="polite">{shown}</div>;
}

function SendLink({
  open,
  friends,
  onClose,
}: {
  open: boolean;
  friends: Friends;
  onClose: () => void;
}) {
  return (
    <ShareDialog
      open={open}
      title="Send your link"
      things={[
        { title: "Add me on wingfoil.ie", href: friendHref(friends.code) },
      ]}
      onClose={onClose}
    />
  );
}
