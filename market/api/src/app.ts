/**
 * The HTTP surface. The marketplace lives under /api/market, the community
 * under /api/community, the forecast for AI assistants under /api/mcp and for
 * a watch under /api/watch, Gust
 * the in-app companion under /api/companion, the app's star-condition
 * alerts under /api/alerts, the comments under
 * /api/comments, lost and found under /api/lost-found, the sessions
 * riders save under /api/sessions, their friends under /api/friends, events
 * under /api/events, the videos riders send of a spot under /api/videos and
 * the site's own routes (/api/me) beside them, so
 * the same routes work behind a same-origin proxy in development and on their
 * own address in production.
 */
import { Hono, type Context, type Next } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import {
  optionalAuth,
  requireAuth,
  type AuthVariables,
  type Verifier,
} from "./auth.js";
import { fail } from "./errors.js";
import type { Features } from "./env.js";
import { ID_PATTERN, newId } from "./ids.js";
import { reportLetter, type TeamMail } from "./letter.js";
import { createMarketLimiter, type MarketLimiter } from "./limits.js";
import type { ModLogEntry, PhotoRow, Repo } from "./repo.js";
import {
  createUploadsRouter,
  keyBelongsTo,
  UPLOADS_PATH,
  type Storage,
} from "./storage.js";
import {
  createAlertsRouter,
  type AlertsDeps,
} from "../../../alerts/api/router.js";
import {
  createCommentsRouter,
  type CommentsDeps,
} from "../../../comments/api/router.js";
import { mentionsOf } from "../../../comments/api/mentions.js";
import { subjectsOf } from "../../../comments/api/subjects.js";
import {
  createLostFoundRouter,
  type LostFoundDeps,
} from "../../../lostfound/api/router.js";
import {
  createSessionsRouter,
  type SessionsDeps,
} from "../../../sessions/api/router.js";
import {
  createEventsRouter,
  type EventsDeps,
} from "../../../events/api/router.js";
import {
  createPointsRouter,
  type PointsDeps,
} from "../../../points/api/router.js";
import {
  createFriendsRouter,
  onlineNow,
  type FriendsDeps,
} from "../../../friends/api/router.js";
import {
  createNotifier,
  type Notifier,
} from "../../../notifications/api/notify.js";
import type { PushSender } from "../../../notifications/api/push.js";
import type { NotificationsRepo } from "../../../notifications/api/repo.js";
import {
  createFavouritesRouter,
  createNotificationsRouter,
} from "../../../notifications/api/router.js";
import { activeMembers } from "../../../site/api/active.js";
import {
  createVideosRouter,
  type VideosDeps,
} from "../../../videos/api/router.js";
import {
  dayStart,
  rateLimited,
  untilTomorrowMs,
  type Limiter,
} from "../../../community/api/limits.js";
import type { Repo as CommunityRepo } from "../../../community/api/repo.js";
import { createCommunityRouter } from "../../../community/api/router.js";
import {
  createCompanionRouter,
  type CompanionDeps,
} from "../../../companion/api/router.js";
import { createMcpRouter } from "../../../mcp/api/server.js";
import { createWatchRouter } from "../../../mcp/api/watch.js";
import type { ForecastSource } from "../../../mcp/api/source.js";
import {
  createClerkMailRouter,
  type ClerkMailDeps,
} from "../../../site/api/clerkMail.js";
import { signOutForgotten } from "../../../site/api/forget.js";
import {
  blockSuspended,
  createSiteRouter,
  isSuspended,
  meHandlers,
} from "../../../site/api/router.js";
import {
  createRiderRouter,
  memoryRidersRepo,
  type RidersRepo,
} from "../../../site/api/riders.js";
import { ensureUser, type People } from "../../../site/api/users.js";
import { hasContact } from "../../../site/shared/types.js";
import {
  CATEGORIES,
  CONDITIONS,
  COUNTIES,
  CURRENCIES,
  LIMITS,
  type Listing,
  type MePayload,
  type PhotoInput,
  type ReportReason,
  type ReviewEligibility,
  type SellerContact,
} from "../../shared/types.js";
import {
  issuesByField,
  listingInputSchema,
  parseListingQuery,
  presignRequestSchema,
  reportInputSchema,
  reviewInputSchema,
  suspendInputSchema,
  takedownInputSchema,
} from "../../shared/validate.js";

export interface AppDeps {
  repo: Repo;
  /** The forum's own persistence seam, beside the marketplace's. */
  community: CommunityRepo;
  /** The site's `users` table and where a new row's name comes from. */
  people: People;
  /** What the account keeps of the rider. Left out, kept in memory. */
  riders?: RidersRepo;
  verify: Verifier;
  storage: Storage;
  storagePrefix: string;
  corsOrigins: string[] | "*";
  authMode: "clerk" | "dev";
  /** The clock that edit windows and rate limits are measured on. Tests move it. */
  now?: () => Date;
  /** The community's rate limits. Left out, the real ones; see community/api/limits.ts. */
  limiter?: Limiter;
  /** The marketplace's own. Left out, the real ones; see limits.ts. */
  marketLimiter?: MarketLimiter;
  /**
   * Where the MCP endpoint reads the published forecast. Left out, /api/mcp
   * is not mounted.
   */
  forecast?: ForecastSource;
  /**
   * Gust, the companion. Left out, /api/companion is still mounted and says
   * it is not configured, so the site can show Gust asleep rather than broken.
   */
  companion?: Omit<CompanionDeps, "source" | "enabled">;
  /**
   * The sections switched on (FEATURE_*, env.ts). Left out, everything is on,
   * as the tests and the e2e API want. A section that is off answers 404 off
   * for its routes; Gust says he is off from /api/companion/status.
   */
  features?: Partial<Features>;
  /**
   * The app's star-condition alerts (alerts/api). Left out, /api/alerts is
   * not mounted; with FEATURE_ALERTS off it answers 404 off.
   */
  alerts?: AlertsDeps;
  /** Comments, on whatever has them. Left out, /api/comments is not mounted. */
  comments?: Omit<CommentsDeps, "people" | "subjects" | "mentions">;
  /** Lost and found. Left out, /api/lost-found is not mounted. */
  lostFound?: Omit<LostFoundDeps, "people" | "storage">;
  /** Events on the map. Left out, /api/events is not mounted. */
  events?: Omit<EventsDeps, "people" | "storage">;
  /** Riders’ sessions. Left out, /api/sessions is not mounted. */
  sessions?: Omit<SessionsDeps, "people">;
  /** What riders earn for helping. Left out, /api/points is not mounted. */
  points?: Omit<PointsDeps, "people">;
  /** Who has added whom. It goes with the riders’ sessions. Left out, /api/friends is not mounted. */
  friends?: Pick<FriendsDeps, "repo" | "limiter" | "now">;
  /**
   * Riders' favourite spots and what they are told of: there while comments or
   * events are. `push` sends it to phones and computers; `made` is handed what
   * sends what is due, every fifteen minutes.
   */
  notifications?: {
    repo: NotificationsRepo;
    push?: PushSender;
    made?: (notifier: Notifier) => void;
  };
  /** Videos of a spot, sent to the site's team. Left out, /api/videos is not mounted. */
  videos?: Omit<VideosDeps, "people">;
  /** Who is told when a listing is reported. Left out, the Reports tab alone says. */
  reportMail?: TeamMail;
  /** The site's own emails. Left out, /api/hooks/clerk is not mounted. */
  clerkMail?: ClerkMailDeps;
}

type Env = { Variables: AuthVariables };

const JSON_LIMIT = 64 * 1024;

/** The site's own origin may call the API, and no other site's pages. */
export const siteCors = (origin: string[] | "*") =>
  cors({
    origin,
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type"],
    maxAge: 600,
  });

export function createApp(deps: AppDeps) {
  const { repo, people, storage } = deps;
  const now = deps.now ?? (() => new Date());
  const limiter = deps.marketLimiter ?? createMarketLimiter(now);
  const riders = deps.riders ?? memoryRidersRepo(people.users);
  const app = new Hono<Env>();
  const features: Features = {
    gust: true,
    market: true,
    community: true,
    alerts: true,
    comments: true,
    lostFound: true,
    events: true,
    sessions: true,
    points: true,
    ...deps.features,
  };

  // A section that is switched off. The marketplace keeps its health check,
  // and the photos under it, which every section's pictures are served from.
  const off =
    (what: string, keep: RegExp | null) => async (c: Context, next: Next) => {
      if (keep?.test(c.req.path)) return next();
      return c.json(
        { error: "off", message: `${what} switched off on this site.` },
        404,
      );
    };
  if (!features.market)
    app.use(
      "/api/market/*",
      off("The marketplace is", /^\/api\/market\/(health$|uploads\/)/),
    );
  if (!features.community)
    app.use("/api/community/*", off("The community is", null));
  if (!features.alerts)
    app.use("/api/alerts/*", off("The alerts service is", null));

  if (!features.comments) app.use("/api/comments/*", off("Comments are", null));
  if (!features.lostFound)
    app.use("/api/lost-found/*", off("Lost and found is", null));
  if (!features.events) app.use("/api/events/*", off("Events are", null));
  if (!features.sessions) {
    app.use("/api/sessions/*", off("Riders’ activities are", null));
    app.use("/api/friends/*", off("Friends are", null));
  }

  if (!features.points) app.use("/api/points/*", off("Points are", null));

  for (const path of [
    "/api/market/*",
    "/api/comments/*",
    "/api/lost-found/*",
    "/api/events/*",
    "/api/sessions/*",
    "/api/videos/*",
    "/api/points/*",
    "/api/friends/*",
    "/api/favourites/*",
    "/api/notifications/*",
    "/api/community/*",
    "/api/me",
    "/api/me/*",
  ]) {
    app.use(path, siteCors(deps.corsOrigins));
    app.use(path, optionalAuth(deps.verify));
    app.use(path, signOutForgotten(people.users));
  }

  // Gust is public and carries no credentials, but the site may call it from
  // another origin in production, as it calls the marketplace.
  app.use(
    "/api/companion/*",
    cors({
      origin: deps.corsOrigins === "*" ? "*" : deps.corsOrigins,
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Content-Type"],
      maxAge: 600,
    }),
  );

  app.onError((err, c) => {
    if (err instanceof HTTPException) return err.getResponse();
    if (err instanceof ZodError) {
      return c.json(
        {
          error: "invalid",
          message: "Some fields need attention.",
          details: issuesByField(err),
        },
        400,
      );
    }
    console.error(err);
    return c.json(
      { error: "internal", message: "Something went wrong on our side." },
      500,
    );
  });

  app.notFound((c) =>
    c.json({ error: "not_found", message: "No such route." }, 404),
  );

  if (deps.clerkMail)
    app.route("/api/hooks/clerk", createClerkMailRouter(deps.clerkMail));

  const r = new Hono<Env>();
  r.use("*", blockSuspended(people.users));

  r.get("/health", (c) => c.json({ ok: true }));

  r.get("/meta", (c) =>
    c.json({
      categories: CATEGORIES,
      conditions: CONDITIONS,
      counties: COUNTIES,
      currencies: CURRENCIES,
      limits: LIMITS,
      auth: deps.authMode,
    }),
  );

  // ---- listings -----------------------------------------------------------

  r.get("/listings", async (c) => {
    const query = parseListingQuery(new URL(c.req.url).searchParams);
    return c.json(await repo.listListings(query, c.var.userId));
  });

  const isStaff = async (userId: string | null) =>
    userId != null && (await people.users.getUser(userId))?.role === "staff";

  async function sellerSuspended(sellerId: string): Promise<boolean> {
    const seller = await people.users.getUser(sellerId);
    return seller != null && isSuspended(seller, now().getTime());
  }

  async function visibleListing(
    id: string,
    viewerId: string | null,
  ): Promise<Listing> {
    if (!ID_PATTERN.test(id))
      fail(404, "not_found", "That listing does not exist.");
    const listing = await repo.getListing(id, viewerId);
    // A removed listing, or a suspended seller's, is gone for everyone but its
    // owner and the site's team, who may be looking into a report on it.
    if (
      !listing ||
      (listing.seller.id !== viewerId &&
        (listing.status === "removed" ||
          (await sellerSuspended(listing.seller.id))) &&
        !(await isStaff(viewerId)))
    ) {
      fail(
        404,
        "not_found",
        "That listing does not exist or has been removed.",
      );
    }
    return listing;
  }

  async function ownedListing(id: string, userId: string): Promise<Listing> {
    const listing = await visibleListing(id, userId);
    if (listing.seller.id !== userId)
      fail(403, "forbidden", "Only the seller can change this listing.");
    if (listing.takedownReason)
      fail(
        403,
        "taken_down",
        "The site’s team took this listing down, so it cannot be changed or relisted.",
      );
    return listing;
  }

  r.get("/listings/:id", async (c) =>
    c.json(await visibleListing(c.req.param("id"), c.var.userId)),
  );

  /**
   * Turn the client's photo list into rows. Existing photos are matched by
   * id against what the listing already has; new ones must be keys this API
   * issued to this user. Returns the rows plus the storage keys to drop.
   */
  function resolvePhotos(
    inputs: PhotoInput[],
    existing: PhotoRow[],
    userId: string,
  ): { rows: PhotoRow[]; removedKeys: string[] } {
    const byId = new Map(existing.map((p) => [p.id, p]));
    const seen = new Set<string>();
    const rows: PhotoRow[] = inputs.map((input, position) => {
      if (input.id) {
        const current = byId.get(input.id);
        if (!current)
          fail(
            400,
            "invalid",
            "A photo you referenced is not on this listing.",
            { photos: input.id },
          );
        if (seen.has(current.id))
          fail(400, "invalid", "The same photo was listed twice.");
        seen.add(current.id);
        return { ...current, position };
      }
      const key = input.key!;
      if (!keyBelongsTo(key, deps.storagePrefix, userId)) {
        fail(400, "invalid", "A photo upload key was not issued to you.", {
          photos: key,
        });
      }
      if (seen.has(key))
        fail(400, "invalid", "The same photo was listed twice.");
      seen.add(key);
      return {
        id: newId(),
        storageKey: key,
        url: storage.publicUrl(key),
        width: input.width ?? null,
        height: input.height ?? null,
        position,
      };
    });
    const kept = new Set(rows.map((p) => p.id));
    return {
      rows,
      removedKeys: existing
        .filter((p) => !kept.has(p.id))
        .map((p) => p.storageKey),
    };
  }

  async function discard(keys: string[]) {
    await Promise.allSettled(keys.map((k) => storage.delete(k)));
  }

  /**
   * Publishing a listing is the one thing on the site that needs a way to
   * reach you, so this is where it is asked for, not when the row is made.
   */
  function requireContact(seller: { contactEmail: string | null } | null) {
    if (!seller || !hasContact(seller)) {
      fail(
        409,
        "contact_required",
        "Add a contact email to your profile first, so buyers can reach you.",
      );
    }
  }

  r.post(
    "/listings",
    requireAuth,
    bodyLimit({ maxSize: JSON_LIMIT }),
    async (c) => {
      const userId = c.var.userId!;
      requireContact(await ensureUser(people, userId));
      if (
        (await repo.countActiveBySeller(userId)) >=
        LIMITS.activeListingsPerSeller
      ) {
        fail(
          409,
          "limit",
          `You can have at most ${LIMITS.activeListingsPerSeller} live listings at once.`,
        );
      }
      const { photos, ...fields } = listingInputSchema.parse(
        await c.req.json(),
      );
      const { rows } = resolvePhotos(photos, [], userId);
      limiter.take(userId, "listing");
      const listing = await repo.createListing(newId(), userId, fields, rows);
      return c.json(listing, 201);
    },
  );

  r.put(
    "/listings/:id",
    requireAuth,
    bodyLimit({ maxSize: JSON_LIMIT }),
    async (c) => {
      const userId = c.var.userId!;
      const current = await ownedListing(c.req.param("id"), userId);
      requireContact(await people.users.getUser(userId));
      const { photos, ...fields } = listingInputSchema.parse(
        await c.req.json(),
      );
      const existing = await repo.listingPhotos(current.id);
      const { rows, removedKeys } = resolvePhotos(photos, existing, userId);
      const listing = await repo.updateListing(current.id, fields, rows);
      await discard(removedKeys);
      return c.json({ ...listing, saved: current.saved, isOwner: true });
    },
  );

  r.post(
    "/listings/:id/status",
    requireAuth,
    bodyLimit({ maxSize: JSON_LIMIT }),
    async (c) => {
      const userId = c.var.userId!;
      const current = await ownedListing(c.req.param("id"), userId);
      const body = (await c.req.json()) as { status?: string };
      if (
        body.status !== "active" &&
        body.status !== "sold" &&
        body.status !== "removed"
      ) {
        fail(400, "invalid", "Status must be active, sold or removed.");
      }
      if (body.status === "active" && current.status !== "active") {
        if (
          (await repo.countActiveBySeller(userId)) >=
          LIMITS.activeListingsPerSeller
        ) {
          fail(
            409,
            "limit",
            `You can have at most ${LIMITS.activeListingsPerSeller} live listings at once.`,
          );
        }
      }
      // Asked for first: a listing that is removed lets go of its photos.
      const photos = await repo.listingPhotos(current.id);
      const listing = await repo.setListingStatus(current.id, body.status);
      if (body.status === "removed")
        await discard(photos.map((p) => p.storageKey));
      return c.json({ ...listing!, saved: current.saved, isOwner: true });
    },
  );

  r.get("/listings/:id/contact", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const listing = await visibleListing(c.req.param("id"), userId);
    const profile = await people.users.getUser(listing.seller.id);
    if (!profile) fail(404, "not_found", "The seller's profile is gone.");
    if (
      listing.seller.id !== userId &&
      !(await repo.hasEnquired(userId, listing.id))
    ) {
      // Enough for anyone buying, and too few to collect everyone's address.
      if (
        (await repo.countEnquiriesBy(userId, dayStart(now()))) >=
        LIMITS.contactsPerDay
      )
        rateLimited(
          untilTomorrowMs(now()),
          `You have asked ${LIMITS.contactsPerDay} sellers for their details today, which is the most anyone can. You can ask more tomorrow.`,
        );
      await repo.recordEnquiry(userId, listing.id);
    }
    const contact: SellerContact = {
      displayName: profile.displayName,
      email: profile.contactEmail,
      listingId: listing.id,
    };
    return c.json(contact);
  });

  // ---- reviews ------------------------------------------------------------

  /**
   * You can rate a seller once per listing, and only after asking for their
   * contact details on it. That is the closest thing a free classifieds site
   * has to proof of a transaction without getting between buyer and seller.
   */
  async function eligibility(
    listing: Listing,
    userId: string | null,
  ): Promise<ReviewEligibility> {
    if (!userId)
      return { canReview: false, reason: "signed-out", existing: null };
    if (listing.seller.id === userId)
      return { canReview: false, reason: "own-listing", existing: null };
    const existing = await repo.getReview(userId, listing.id);
    if (existing) return { canReview: true, reason: "ok", existing };
    if (!(await repo.hasEnquired(userId, listing.id)))
      return { canReview: false, reason: "no-enquiry", existing: null };
    return { canReview: true, reason: "ok", existing: null };
  }

  r.get("/listings/:id/review", requireAuth, async (c) => {
    const listing = await visibleListing(c.req.param("id"), c.var.userId);
    return c.json(await eligibility(listing, c.var.userId));
  });

  r.put(
    "/listings/:id/review",
    requireAuth,
    bodyLimit({ maxSize: JSON_LIMIT }),
    async (c) => {
      const userId = c.var.userId!;
      const listing = await visibleListing(c.req.param("id"), userId);
      const status = await eligibility(listing, userId);
      if (!status.canReview) {
        const messages: Record<ReviewEligibility["reason"], string> = {
          ok: "",
          "signed-out": "Sign in to leave a review.",
          "own-listing": "You cannot review your own listing.",
          "no-enquiry":
            "Ask the seller for their contact details first; reviews are for people who actually got in touch.",
          "profile-required":
            "Set up your profile so the seller knows who is reviewing them.",
        };
        fail(403, status.reason, messages[status.reason]);
      }
      const input = reviewInputSchema.parse(await c.req.json());
      limiter.take(userId, "review");
      // The review names its reviewer, so the reviewer needs a row by now.
      await ensureUser(people, userId);
      const review = await repo.upsertReview(
        newId(),
        listing.seller.id,
        userId,
        listing.id,
        input,
      );
      return c.json(review, status.existing ? 200 : 201);
    },
  );

  // ---- sellers ------------------------------------------------------------

  r.get("/sellers/:id", async (c) => {
    const page = await repo.getSellerPage(c.req.param("id"), c.var.userId);
    if (!page) fail(404, "not_found", "There is no such seller.");
    return c.json(page);
  });

  r.put(
    "/listings/:id/saved",
    requireAuth,
    bodyLimit({ maxSize: JSON_LIMIT }),
    async (c) => {
      const userId = c.var.userId!;
      const listing = await visibleListing(c.req.param("id"), userId);
      const body = (await c.req.json()) as { saved?: unknown };
      if (typeof body.saved !== "boolean")
        fail(400, "invalid", "Send { saved: true | false }.");
      await repo.setSaved(userId, listing.id, body.saved);
      return c.json({ id: listing.id, saved: body.saved });
    },
  );

  // ---- reports, and what the site's team does about them --------------------

  r.post(
    "/listings/:id/report",
    requireAuth,
    bodyLimit({ maxSize: JSON_LIMIT }),
    async (c) => {
      const userId = c.var.userId!;
      const listing = await visibleListing(c.req.param("id"), userId);
      if (listing.seller.id === userId)
        fail(403, "own-listing", "You cannot report your own listing.");
      const input = reportInputSchema.parse(await c.req.json());
      if (
        (await repo.countReportsBy(userId, dayStart(now()))) >=
        LIMITS.reportsPerDay
      )
        rateLimited(
          untilTomorrowMs(now()),
          `That is ${LIMITS.reportsPerDay} reports today, which is the most anyone can send. You can report again tomorrow.`,
        );
      // The report's row names its reporter, so they need a row by now.
      await ensureUser(people, userId);
      const report = {
        id: newId(),
        listingId: listing.id,
        reporterId: userId,
        reason: input.reason,
        note: input.note ?? null,
      };
      // A member putting their open report another way is not news.
      if (await repo.addReport(report)) await tellTeam(listing, report);
      return c.json({ ok: true }, 201);
    },
  );

  /** The report is kept already, so a letter lost is only said. */
  async function tellTeam(
    listing: Listing,
    report: { reason: ReportReason; note: string | null },
  ) {
    const mail = deps.reportMail;
    if (!mail) return;
    try {
      await mail.send(
        mail.to,
        reportLetter(mail.siteUrl, { listing, ...report }),
      );
    } catch (err) {
      console.error(`market: the email about ${listing.id} did not go`, err);
    }
  }

  /** After requireAuth. A member is refused before anything is read or written. */
  const staffOnly = async (c: Context<Env>, next: Next) => {
    if (!(await isStaff(c.var.userId)))
      fail(403, "forbidden", "Only the site’s team can do that.");
    await next();
  };

  const log = (entry: Omit<ModLogEntry, "id">) =>
    repo.addModLog({ id: newId(), ...entry });

  r.get("/reports", requireAuth, staffOnly, async (c) =>
    c.json(await repo.openReports()),
  );

  r.post("/listings/:id/dismiss-reports", requireAuth, staffOnly, async (c) => {
    const listing = await visibleListing(c.req.param("id"), c.var.userId);
    await repo.resolveReports(listing.id, "dismissed");
    await log({
      actorId: c.var.userId!,
      action: "dismiss-reports",
      targetType: "listing",
      targetId: listing.id,
      reason: null,
    });
    return c.json({ ok: true });
  });

  r.post(
    "/listings/:id/takedown",
    requireAuth,
    staffOnly,
    bodyLimit({ maxSize: JSON_LIMIT }),
    async (c) => {
      const listing = await visibleListing(c.req.param("id"), c.var.userId);
      const { reason } = takedownInputSchema.parse(await c.req.json());
      const photos = await repo.listingPhotos(listing.id);
      await repo.takeDown(listing.id, reason);
      await repo.resolveReports(listing.id, "removed");
      await log({
        actorId: c.var.userId!,
        action: "takedown",
        targetType: "listing",
        targetId: listing.id,
        reason,
      });
      await discard(photos.map((p) => p.storageKey));
      return c.json({ ok: true });
    },
  );

  // The same suspension the community sets: it holds across the whole site.
  r.put(
    "/sellers/:id/suspend",
    requireAuth,
    staffOnly,
    bodyLimit({ maxSize: JSON_LIMIT }),
    async (c) => {
      const { until } = suspendInputSchema.parse(await c.req.json());
      if (until && Date.parse(until) <= now().getTime())
        fail(400, "invalid", "Suspend until a moment that is still to come.");
      const seller = await people.users.getUser(c.req.param("id"));
      if (!seller) fail(404, "not_found", "There is no such seller.");
      if (seller.role === "staff")
        fail(
          403,
          "forbidden",
          "Someone on the site’s team cannot be suspended.",
        );
      await people.users.setSuspendedUntil(
        seller.id,
        until ? new Date(until) : null,
      );
      await log({
        actorId: c.var.userId!,
        action: until ? "suspend" : "unsuspend",
        targetType: "user",
        targetId: seller.id,
        reason: until ? `Until ${until}` : null,
      });
      return c.json({ id: seller.id, suspendedUntil: until });
    },
  );

  // ---- me -----------------------------------------------------------------

  // The marketplace's account page wants your row and your listings in one
  // answer. The row itself is the site's: GET reads it the way /api/me does
  // and PUT is /api/me's own handler under this path.
  const me = meHandlers(people);

  r.get("/me", requireAuth, async (c) => {
    const userId = c.var.userId!;
    const profile = await ensureUser(people, userId);
    const [listings, saved, enquiries, reviewsGiven] = await Promise.all([
      repo.listBySeller(userId),
      repo.listSaved(userId),
      repo.enquiryCounts(userId),
      repo.reviewsGiven(userId),
    ]);
    const payload: MePayload = {
      profile,
      listings,
      saved,
      enquiries,
      reviewsGiven,
    };
    return c.json(payload);
  });

  r.put("/me", requireAuth, bodyLimit({ maxSize: JSON_LIMIT }), me.put);

  // ---- uploads ------------------------------------------------------------

  r.post(
    "/uploads",
    requireAuth,
    bodyLimit({ maxSize: JSON_LIMIT }),
    async (c) => {
      const { contentType, byteLength } = presignRequestSchema.parse(
        await c.req.json(),
      );
      limiter.take(c.var.userId!, "upload");
      const key = storage.keyFor(c.var.userId!, contentType);
      return c.json(await storage.presign(key, contentType, byteLength));
    },
  );

  if (storage.uploads)
    app.route(UPLOADS_PATH, createUploadsRouter(storage.uploads));
  app.route("/api/market", r);
  app.route(
    "/api/community",
    createCommunityRouter({
      repo: deps.community,
      people,
      storage,
      authMode: deps.authMode,
      now: deps.now,
      limiter: deps.limiter,
    }),
  );
  if (deps.forecast) {
    app.route("/api/mcp", createMcpRouter({ source: deps.forecast }));
    app.route("/api/watch", createWatchRouter({ source: deps.forecast }));
  }
  app.route(
    "/api/companion",
    createCompanionRouter({
      client: null,
      ...deps.companion,
      source: deps.forecast ?? null,
      enabled: features.gust,
    }),
  );
  const friends = features.sessions ? deps.friends?.repo : undefined;
  const online = friends && onlineNow(friends, deps.friends?.now);
  const friendIds =
    friends &&
    (async (id: string) =>
      new Set((await friends.of(id)).map((f) => f.userId)));
  // A section that is switched off has nothing in it.
  const sections = {
    people,
    events: features.events ? deps.events?.repo : undefined,
    sessions:
      features.sessions && deps.sessions
        ? { repo: deps.sessions.repo, now: deps.sessions.now ?? now }
        : undefined,
    lostFound: features.lostFound ? deps.lostFound?.repo : undefined,
  };
  const comments =
    deps.comments && features.comments
      ? {
          repo: deps.comments.repo,
          subjects: subjectsOf({
            ...sections,
            listing: async (id, { userId }) => {
              if (!features.market) return null;
              try {
                return (await visibleListing(id, userId)).title;
              } catch (err) {
                if (err instanceof HTTPException) return null;
                throw err;
              }
            },
          }),
        }
      : undefined;
  const mentions =
    comments &&
    mentionsOf({
      ...sections,
      comments: comments.repo,
      subjects: comments.subjects,
      listings: features.market ? repo : undefined,
      friendsOf: friends && ((id) => friends.of(id)),
      now,
    });
  const notifier =
    deps.notifications && (comments || sections.events)
      ? createNotifier({
          people,
          comments: comments && mentions && { ...comments, mentions },
          events: sections.events,
          onlineNow: online,
          now: deps.events?.now ?? now,
          ...deps.notifications,
        })
      : undefined;
  if (notifier) deps.notifications?.made?.(notifier);
  if (deps.comments && comments && mentions)
    app.route(
      "/api/comments",
      createCommentsRouter({
        people,
        subjects: comments.subjects,
        mentions,
        onlineNow: online,
        tell: notifier,
        points: features.points ? deps.points?.repo : undefined,
        ...deps.comments,
      }),
    );
  if (deps.notifications)
    app.route(
      "/api/favourites",
      createFavouritesRouter({ people, repo: deps.notifications.repo }),
    );
  if (deps.notifications && notifier)
    app.route(
      "/api/notifications",
      createNotificationsRouter({
        people,
        repo: deps.notifications.repo,
        notifier,
        now,
      }),
    );
  if (deps.lostFound)
    app.route(
      "/api/lost-found",
      createLostFoundRouter({ people, storage, ...deps.lostFound }),
    );
  if (deps.sessions)
    app.route(
      "/api/sessions",
      createSessionsRouter({
        people,
        friendsOf: friendIds,
        onlineNow: online,
        ...deps.sessions,
      }),
    );
  if (deps.events)
    app.route(
      "/api/events",
      createEventsRouter({
        people,
        storage,
        friendsOf: friends && ((id) => friends.mutual(id)),
        tell: notifier,
        ...deps.events,
      }),
    );
  if (deps.videos)
    app.route("/api/videos", createVideosRouter({ people, ...deps.videos }));
  if (deps.points)
    app.route("/api/points", createPointsRouter({ people, ...deps.points }));
  if (deps.friends) {
    const events = features.events ? deps.events : undefined;
    app.route(
      "/api/friends",
      createFriendsRouter({
        people,
        active: () =>
          activeMembers({
            sessions: deps.sessions?.repo,
            comments: features.comments ? deps.comments?.repo : undefined,
            events: events?.repo,
          }),
        sessions: deps.sessions?.repo,
        events: events && { repo: events.repo, now: events.now ?? now },
        points: features.points ? deps.points?.repo : undefined,
        ...deps.friends,
      }),
    );
  }
  if (deps.alerts) app.route("/api/alerts", createAlertsRouter(deps.alerts));
  app.route("/api", createRiderRouter(people, riders));
  app.route(
    "/api",
    createSiteRouter({
      people,
      riders,
      sections: [
        (id) => repo.forgetSeller(id),
        (id) => deps.community.forgetMember(id),
        async (id) => {
          await deps.comments?.repo.forgetMember(id);
          return [];
        },
        async (id) => {
          await deps.points?.repo.forget(id);
          return [];
        },
        async (id) => (await deps.lostFound?.repo.forget(id)) ?? [],
        async (id) => (await deps.events?.repo.forget(id)) ?? [],
        async (id) => (await deps.videos?.repo.forget(id)) ?? [],
        async (id) => {
          await deps.friends?.repo.forget(id);
          return [];
        },
        async (id) => {
          await deps.notifications?.repo.forget(id);
          return [];
        },
        async (id) => {
          await deps.sessions?.repo.forget(id);
          return [];
        },
      ],
      deletePhoto: (key) => storage.delete(key),
    }),
  );
  return app;
}
