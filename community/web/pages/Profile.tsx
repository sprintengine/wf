/**
 * A member: their face, name, handle, county and bio, the spot they ride most
 * and what they ride, and the threads they started. Public, like the threads. On your own there are two things more: the
 * form that edits the profile, and the one setting following has.
 *
 * The row is the site's (`/api/me`), one for the marketplace and the community.
 * How to reach someone is the marketplace's business and is neither shown nor
 * edited here; it is sent back as it came, because that PUT resets what it is
 * not sent.
 */
import { Pencil, Tag as ForSale } from "lucide-react";
import { useEffect, useId, useState, type FormEvent } from "react";
import { useSiteAuth } from "../../../shared/web/auth";
import { DeleteAccount } from "../../../shared/web/DeleteAccount";
import { FEATURES } from "../../../shared/web/features";
import { usePageTitle } from "../../../shared/web/usePageTitle";
import {
  COUNTIES,
  USER_LIMITS,
  type County,
  type User,
  type UserInput,
} from "../../../site/shared/types";
import { userInputSchema } from "../../../site/shared/validate";
import {
  Avatar,
  Button,
  Card,
  Empty,
  Field,
  Heading,
  Notice,
  Rows,
  Select,
  Skeleton,
  SwitchRow,
  Tag,
  TextArea,
  TextInput,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import type { MemberProfile } from "../../shared/types";
import { ApiRequestError, useApi } from "../api";
import { MembersOnly } from "../components/MembersOnly";
import { ReadInstead } from "../components/ReadInstead";
import { spotLabel, useSpotOptions } from "../components/NewThreadDialog";
import { PageHead } from "../components/PageHead";
import { SpotCard } from "../components/SpotCard";
import { Suspension } from "../components/Suspension";
import { ThreadList } from "../components/ThreadList";
import { useMember } from "../hooks";
import { useNow } from "../useThread";
import { ME, SETTINGS_ID, navigate, paths, routed } from "../router";

export const profileStyles = tv({
  slots: {
    head: "flex items-center gap-7 max-rail:gap-4",
    text: "grid min-w-0 flex-1 justify-items-start gap-3",
    name: "inline-flex flex-wrap items-center gap-2",
    bio: "m-0 max-w-reading font-body text-prose whitespace-pre-line text-ink-2",
    // The spot they ride most beside what they ride.
    about: "grid gap-4 rail:grid-cols-2",
    rides: "flex flex-col gap-1",
    ridesName: "font-body text-body text-ink-muted",
    ridesRows: "m-0 flex flex-1 flex-col divide-y divide-line",
    ridesRow:
      "flex min-h-13 flex-1 items-center justify-between gap-4 font-body text-prose",
    ridesWhat: "font-semibold text-ink",
    ridesValue: "m-0 min-w-0 text-right text-ink-2",
    form: "grid max-w-form gap-5",
    pair: "grid gap-5 rail:grid-cols-2",
    trio: "grid gap-5 rail:grid-cols-3",
    actions: "flex flex-wrap items-center justify-end gap-2",
    edit: "self-start",
    account: "flex flex-wrap items-center gap-1",
    loading: "grid gap-3",
    short: "w-1/3",
    hidden: "sr-only",
  },
});

const monthAndYear = new Intl.DateTimeFormat("en-IE", {
  month: "long",
  year: "numeric",
});

/** "@aoife-k · Dublin · Joined September 2026 · 12 messages". */
export function memberLine(
  member: Pick<MemberProfile, "handle" | "county" | "joinedAt" | "messages">,
): string {
  return [
    `@${member.handle}`,
    member.county,
    `Joined ${monthAndYear.format(new Date(member.joinedAt))}`,
    member.messages === 1 ? "1 message" : `${member.messages} messages`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** What the profile form edits. The rest of the row is not this page's. */
export interface ProfileDraft {
  displayName: string;
  handle: string;
  county: County | null;
  bio: string;
  homeSpot: string;
  wings: string;
  board: string;
  foil: string;
}

export const draftOf = (user: User): ProfileDraft => ({
  displayName: user.displayName,
  handle: user.handle,
  county: user.county,
  bio: user.bio ?? "",
  homeSpot: user.homeSpot ?? "",
  wings: user.wings ?? "",
  board: user.board ?? "",
  foil: user.foil ?? "",
});

/**
 * The whole row, as PUT /api/me wants it, with what this page changed laid over
 * it. That PUT resets a contact field it is not sent, so how buyers reach this
 * member goes back exactly as it came.
 */
export function profileInput(
  user: User,
  changes: Partial<ProfileDraft> & { autoFollow?: boolean },
): UserInput {
  return {
    displayName: user.displayName,
    handle: user.handle,
    county: user.county,
    bio: user.bio,
    contactEmail: user.contactEmail,
    autoFollow: user.autoFollow,
    homeSpot: user.homeSpot,
    wings: user.wings,
    board: user.board,
    foil: user.foil,
    ...changes,
  };
}

const FIELDS = [
  "displayName",
  "handle",
  "county",
  "bio",
  "homeSpot",
  "wings",
  "board",
  "foil",
] as const;
type FieldName = (typeof FIELDS)[number];
export type ProfileErrors = Partial<Record<FieldName, string>>;

/** The same check the API makes, made first so most mistakes never leave the page. */
export function checkProfile(input: UserInput): ProfileErrors {
  const parsed = userInputSchema.safeParse(input);
  if (parsed.success) return {};
  const fields: ProfileErrors = {};
  for (const issue of parsed.error.issues) {
    const name = String(issue.path[0]);
    if ((FIELDS as readonly string[]).includes(name))
      fields[name as FieldName] ??= issue.message;
  }
  return fields;
}

/** What a refused save says, under the fields it names; the rest goes on top. */
export function saveErrors(error: unknown): {
  fields: ProfileErrors;
  top: string | null;
} {
  const fields: ProfileErrors = {};
  if (error instanceof ApiRequestError)
    for (const [name, detail] of Object.entries(error.details ?? {}))
      if ((FIELDS as readonly string[]).includes(name))
        fields[name as FieldName] = detail;
  const message =
    error instanceof Error ? error.message : "That did not work. Try again.";
  return { fields, top: Object.keys(fields).length ? null : message };
}

export interface ProfileProps {
  handle: string;
}

export function Profile({ handle }: ProfileProps) {
  // `me` is nobody's handle: it is whoever is asking.
  if (handle === ME)
    return (
      <MembersOnly what="your profile">
        <Mine />
      </MembersOnly>
    );
  return <Member key={handle} handle={handle} />;
}

const Loading = ({ what }: { what: string }) => {
  const styles = profileStyles();
  return (
    <div className={styles.loading()} aria-busy="true">
      <span className={styles.hidden()}>Loading {what}…</span>
      <Skeleton className={styles.short()} />
      <Skeleton />
    </div>
  );
};

/** Finds out who is asking, and goes to their profile, keeping the part of it asked for. */
function Mine() {
  const api = useApi();
  const [failure, setFailure] = useState<string | null>(null);
  usePageTitle("Your profile", "Community");
  useEffect(() => {
    let current = true;
    api.me().then(
      (user) => {
        if (current)
          navigate(paths.member(user.handle) + location.hash, {
            replace: true,
          });
      },
      (error: unknown) => {
        if (current)
          setFailure(
            error instanceof Error
              ? error.message
              : "Your profile could not be loaded.",
          );
      },
    );
    return () => {
      current = false;
    };
  }, [api]);
  if (failure)
    return (
      <Notice level="warn" alert title="Your profile could not be loaded">
        {failure}
      </Notice>
    );
  return <Loading what="your profile" />;
}

function Member({ handle }: ProfileProps) {
  const auth = useSiteAuth();
  const styles = profileStyles();
  const { state, reload, loadMore } = useMember(handle);
  usePageTitle(
    state.status === "ready" ? state.member.displayName : "Member",
    "Community",
  );

  if (state.status === "loading") return <Loading what="the profile" />;
  if (state.status === "missing")
    return (
      <Empty
        as="h1"
        title="That member does not exist"
        instead={<ReadInstead />}
        actions={
          <Button {...routed(paths.home())}>Back to the community</Button>
        }
      >
        <p>The link may be old, or they may have changed their handle.</p>
      </Empty>
    );
  if (state.status === "error")
    return (
      <Notice
        level="warn"
        alert
        title="We could not load this profile"
        action={
          <Button size="sm" onClick={reload}>
            Try again
          </Button>
        }
      >
        {state.message}
      </Notice>
    );

  const { member, threads, replied } = state;
  const own = auth.signedIn && auth.userId === member.id;
  return (
    <>
      <div className={styles.head()}>
        <Avatar name={member.displayName} src={member.avatarUrl} size="xl" />
        <div className={styles.text()}>
          <PageHead
            dateline={memberLine(member)}
            title={
              <span className={styles.name()}>
                {member.displayName}
                {member.role === "staff" && <Tag>Staff</Tag>}
              </span>
            }
          />
          {member.bio && <p className={styles.bio()}>{member.bio}</p>}
          {FEATURES.market && <Gear id={member.id} />}
        </div>
      </div>
      <About member={member} />
      {own && <Own onSaved={reload} />}
      <Suspension member={member} />
      <Heading>
        {own ? "Threads you started" : `Threads ${member.displayName} started`}
      </Heading>
      <ThreadList
        state={threads}
        subject="their threads"
        showChannel
        onRetry={reload}
        onMore={loadMore}
        empty={
          <Empty title="No threads yet">
            <p>
              {own
                ? "The threads you start are listed here."
                : "They have not started one."}
            </p>
          </Empty>
        }
      />
      {replied.status === "ready" && replied.items.length > 0 && (
        <>
          <Heading>
            {own
              ? "Threads you replied in"
              : `Threads ${member.displayName} replied in`}
          </Heading>
          <ThreadList
            state={replied}
            subject="the threads they replied in"
            showChannel
            onRetry={reload}
            onMore={loadMore}
            empty={null}
          />
        </>
      )}
    </>
  );
}

/** What a member rides, and what the form shows as an answer to each. */
const RIDES = [
  { key: "wings", name: "Wings", example: "4 and 5 m" },
  { key: "board", name: "Board", example: "90 litres" },
  { key: "foil", name: "Foil", example: "1300 front wing" },
] as const;

/** The spot they ride most and what they ride, as far as they have said. */
function About({ member }: { member: MemberProfile }) {
  const styles = profileStyles();
  const now = useNow();
  const rides = RIDES.filter(({ key }) => member[key]);
  if (!member.homeSpot && !rides.length) return null;
  return (
    <div className={styles.about()}>
      <SpotCard spotId={member.homeSpot} now={now} kind="Home spot" />
      {rides.length > 0 && (
        <Card className={styles.rides()}>
          <span className={styles.ridesName()}>Rides</span>
          <dl className={styles.ridesRows()}>
            {rides.map(({ key, name }) => (
              <div key={key} className={styles.ridesRow()}>
                <dt className={styles.ridesWhat()}>{name}</dt>
                <dd className={styles.ridesValue()}>{member[key]}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}
    </div>
  );
}

/**
 * The way to what they have for sale, where there is any: the account is one
 * for the marketplace and the community. Nothing is said while it is asked,
 * or where it could not be.
 */
function Gear({ id }: { id: string }) {
  const api = useApi();
  const styles = profileStyles();
  const [count, setCount] = useState(0);
  useEffect(() => {
    let current = true;
    api.forSaleBy(id).then(
      (n) => {
        if (current) setCount(n);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [api, id]);
  if (!count) return null;
  return (
    <Button size="sm" className={styles.edit()} href={`/market/seller/${id}`}>
      <ForSale size={15} strokeWidth={1.75} aria-hidden="true" />
      {count === 1 ? "1 thing for sale" : `${count} things for sale`}
    </Button>
  );
}

/**
 * What only the member sees on their own profile. It reads their whole row,
 * which the public profile does not carry.
 */
function Own({ onSaved }: { onSaved: () => void }) {
  const api = useApi();
  const styles = profileStyles();
  const [user, setUser] = useState<User | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  // A save that failed is said under the switch; it must not replace the
  // section the way a settings load that failed does, or there is no switch
  // left to try again with.
  const [saveFailure, setSaveFailure] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    api.me().then(
      (row) => {
        if (current) setUser(row);
      },
      (error: unknown) => {
        if (current)
          setFailure(
            error instanceof Error
              ? error.message
              : "Your settings could not be loaded.",
          );
      },
    );
    return () => {
      current = false;
    };
  }, [api]);

  // The bell's settings link lands on the switch, once there is one to land on.
  const ready = user !== null;
  useEffect(() => {
    if (!ready || location.hash !== `#${SETTINGS_ID}`) return;
    const setting = document.getElementById(SETTINGS_ID);
    setting?.scrollIntoView({ block: "center" });
    setting?.focus();
  }, [ready]);

  if (failure)
    return (
      <Notice level="warn" alert title="Your settings could not be loaded">
        {failure}
      </Notice>
    );
  if (!user) return <Loading what="your settings" />;

  const setAutoFollow = async (on: boolean) => {
    setSaving(true);
    setSaveFailure(null);
    try {
      setUser(await api.updateMe(profileInput(user, { autoFollow: on })));
    } catch (e) {
      setSaveFailure(
        e instanceof Error ? e.message : "That did not work. Try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {editing ? (
        <ProfileForm
          user={user}
          onCancel={() => setEditing(false)}
          onSaved={(saved) => {
            setUser(saved);
            setEditing(false);
            // A new handle is a new URL; the old one now names nobody.
            if (saved.handle !== user.handle)
              navigate(paths.member(saved.handle), { replace: true });
            else onSaved();
          }}
        />
      ) : (
        <div className={styles.account()}>
          <Button size="sm" onClick={() => setEditing(true)}>
            <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>Edit profile</span>
          </Button>
          <DeleteAccount />
        </div>
      )}
      <FollowSwitch
        on={user.autoFollow}
        disabled={saving}
        onChange={setAutoFollow}
      />
      {saveFailure && <Notice level="warn" alert title={saveFailure} />}
    </>
  );
}

/**
 * autoFollow, the one setting following has (D19): a switch, where the bell's
 * settings link lands.
 */
export function FollowSwitch({
  on,
  disabled,
  onChange,
}: {
  on: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Rows as="div">
      <SwitchRow
        id={SETTINGS_ID}
        checked={on}
        disabled={disabled}
        onChange={onChange}
        title="Follow threads I start or reply to"
        detail="The bell tells you about replies to a thread you follow. Off, a thread is followed only when you press Follow on it."
      />
    </Rows>
  );
}

function ProfileForm({
  user,
  onCancel,
  onSaved,
}: {
  user: User;
  onCancel: () => void;
  onSaved: (user: User) => void;
}) {
  const api = useApi();
  const styles = profileStyles();
  const id = useId();
  const spots = useSpotOptions();
  const [draft, setDraft] = useState(() => draftOf(user));
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [top, setTop] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const set = (changes: Partial<ProfileDraft>) =>
    setDraft((was) => ({ ...was, ...changes }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const input = profileInput(user, draft);
    const found = checkProfile(input);
    setErrors(found);
    setTop(null);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      onSaved(await api.updateMe(input));
    } catch (e) {
      const refused = saveErrors(e);
      setErrors(refused.fields);
      setTop(refused.top);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className={styles.form()} onSubmit={submit} noValidate>
      {top && <Notice level="warn" alert title={top} />}
      <div className={styles.pair()}>
        <Field
          label="Nickname"
          htmlFor={`${id}-name`}
          error={errors.displayName}
          hint={`${draft.displayName.length}/${USER_LIMITS.displayNameMax}`}
        >
          <TextInput
            id={`${id}-name`}
            value={draft.displayName}
            maxLength={USER_LIMITS.displayNameMax}
            autoComplete="nickname"
            onChange={(e) => set({ displayName: e.target.value })}
          />
        </Field>
        <Field
          label="Handle"
          htmlFor={`${id}-handle`}
          error={errors.handle}
          hint="For @mentions and this page’s address"
        >
          <TextInput
            id={`${id}-handle`}
            prefix="@"
            value={draft.handle}
            maxLength={USER_LIMITS.handleMax}
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => set({ handle: e.target.value.toLowerCase() })}
          />
        </Field>
      </div>
      <Field label="County" htmlFor={`${id}-county`} error={errors.county}>
        <Select
          id={`${id}-county`}
          value={draft.county ?? ""}
          onChange={(e) =>
            set({ county: (e.target.value || null) as County | null })
          }
        >
          <option value="">Not said</option>
          {COUNTIES.map((county) => (
            <option key={county} value={county}>
              {county}
            </option>
          ))}
        </Select>
      </Field>
      <Field
        label="Bio"
        htmlFor={`${id}-bio`}
        error={errors.bio}
        hint={`${draft.bio.length}/${USER_LIMITS.bioMax}`}
      >
        <TextArea
          id={`${id}-bio`}
          rows={4}
          value={draft.bio}
          maxLength={USER_LIMITS.bioMax}
          onChange={(e) => set({ bio: e.target.value })}
        />
      </Field>
      {spots.length > 0 && (
        <Field
          label="Home spot"
          optional
          htmlFor={`${id}-spot`}
          error={errors.homeSpot}
          hint="The one you ride most. Shown with its wind and stars."
        >
          <Select
            id={`${id}-spot`}
            value={draft.homeSpot}
            onChange={(e) => set({ homeSpot: e.target.value })}
          >
            <option value="">Not said</option>
            {spots.map((spot) => (
              <option key={spot.id} value={spot.id}>
                {spotLabel(spot)}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <div className={styles.trio()}>
        {RIDES.map(({ key, name, example }) => (
          <Field
            key={key}
            label={name}
            optional
            htmlFor={`${id}-${key}`}
            error={errors[key]}
          >
            <TextInput
              id={`${id}-${key}`}
              value={draft[key]}
              placeholder={example}
              maxLength={USER_LIMITS.gearMax}
              onChange={(e) => set({ [key]: e.target.value })}
            />
          </Field>
        ))}
      </div>
      <div className={styles.actions()}>
        <Button variant="quiet" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        {/* Outlined: the view's one filled action is the header's New thread. */}
        <Button type="submit" variant="outline" disabled={saving}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </form>
  );
}
