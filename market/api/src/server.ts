/**
 * The API put together: its repos over one database, who may sign in, Gust
 * and the alerts. The Worker runs it in production (../cloudflare/worker.ts)
 * and Node in development (./index.ts); each brings its own database, its own
 * place for pictures and its own way to the forecast.
 */
import { createEvaluator } from "../../../alerts/api/evaluate.js";
import { expoPush } from "../../../alerts/api/push.js";
import { sqliteAlertsRepo } from "../../../alerts/api/repo-sqlite.js";
import { sqliteCommentsRepo } from "../../../comments/api/repo-sqlite.js";
import { sqliteRepo as sqliteCommunityRepo } from "../../../community/api/repo-sqlite.js";
import { anthropicClient } from "../../../companion/api/agent.js";
import { createBudget } from "../../../companion/api/budget.js";
import { sqliteLedger } from "../../../companion/api/budget-sqlite.js";
import { fakeClient } from "../../../companion/api/fake.js";
import { sqliteEventsRepo } from "../../../events/api/repo-sqlite.js";
import { sqliteFriendsRepo } from "../../../friends/api/repo-sqlite.js";
import { sqliteLostFoundRepo } from "../../../lostfound/api/repo-sqlite.js";
import type { ForecastSource } from "../../../mcp/api/httpSource.js";
import type { Notifier } from "../../../notifications/api/notify.js";
import { webPush } from "../../../notifications/api/push.js";
import { sqliteNotificationsRepo } from "../../../notifications/api/repo-sqlite.js";
import { settleAwards } from "../../../sessions/api/awards.js";
import { sqliteSessionsRepo } from "../../../sessions/api/repo-sqlite.js";
import type { Mailer } from "../../../site/api/mail.js";
import {
  clerkByEmail,
  clerkIdentity,
  clerkRemoval,
  devByEmail,
  devIdentity,
} from "../../../site/api/identity.js";
import { setStaff, sqliteUsersRepo } from "../../../site/api/repo-sqlite.js";
import { sqliteRidersRepo } from "../../../site/api/riders-sqlite.js";
import type { VideoFiles } from "../../../videos/api/files.js";
import { sqlitePointsRepo } from "../../../points/api/repo.js";
import { sqliteVideosRepo } from "../../../videos/api/repo.js";
import { createApp } from "./app.js";
import { clerkVerifier, devVerifier } from "./auth.js";
import { migrate, type Db } from "./db.js";
import type { Config } from "./env.js";
import { sqliteRepo } from "./repo-sqlite.js";
import { SCHEMA } from "./schema.js";
import type { Storage } from "./storage.js";

export async function createServer(
  config: Config,
  parts: {
    db: Db;
    storage: Storage;
    videos: VideoFiles;
    forecast?: ForecastSource;
    /** What sends the site's emails, where there is something to. */
    send?: Mailer;
  },
) {
  const { db, storage, videos, forecast, send } = parts;
  const { auth, companion, features } = config;

  const ran = await migrate(db, SCHEMA);
  if (ran.length) console.log(`api: applied migrations ${ran.join(", ")}`);
  await setStaff(db, config.staff);

  const signedIn = auth.mode === "clerk";
  // Gust: the Claude API with a key, the scripted fake in development when
  // asked for, and otherwise asleep (503 not_configured, never a fake answer).
  // Switched off (FEATURE_GUST unset) he makes no calls whatever is set.
  const client = !features.gust
    ? null
    : companion.fake
      ? fakeClient()
      : companion.apiKey
        ? anthropicClient(companion.apiKey)
        : null;

  const alertsRepo = sqliteAlertsRepo(db);
  const evaluator = createEvaluator({
    repo: alertsRepo,
    source: forecast ?? null,
    push: expoPush({ accessToken: config.alerts.expoAccessToken }),
  });
  const evaluating = features.alerts && config.alerts.evaluate;

  const users = sqliteUsersRepo(db, config.staff);
  const teamMail =
    send && config.mail?.replyTo
      ? { siteUrl: config.mail.siteUrl, to: config.mail.replyTo, send }
      : undefined;

  const sessions = sqliteSessionsRepo(db);
  let notifier: Notifier | undefined;
  const app = createApp({
    repo: sqliteRepo(db),
    community: sqliteCommunityRepo(db),
    people: {
      users,
      identity: signedIn ? clerkIdentity(auth.clerkSecretKey) : devIdentity(),
      byEmail: signedIn ? clerkByEmail(auth.clerkSecretKey) : devByEmail(users),
      removeIdentity: signedIn
        ? clerkRemoval(auth.clerkSecretKey)
        : async () => {},
    },
    riders: sqliteRidersRepo(db),
    comments: { repo: sqliteCommentsRepo(db) },
    lostFound: { repo: sqliteLostFoundRepo(db) },
    events: { repo: sqliteEventsRepo(db) },
    sessions: { repo: sessions },
    friends: { repo: sqliteFriendsRepo(db) },
    notifications: {
      repo: sqliteNotificationsRepo(db),
      push: webPush({ subject: config.siteUrl ?? config.publicUrl }),
      made: (made) => (notifier = made),
    },
    videos: {
      repo: sqliteVideosRepo(db),
      files: videos,
      forecast,
      mail: teamMail,
    },
    points: { repo: sqlitePointsRepo(db), forecast },
    reportMail: teamMail,
    clerkMail:
      config.mail && send
        ? { ...config.mail, community: features.community, send }
        : undefined,
    verify: signedIn ? clerkVerifier(auth) : devVerifier(),
    storage,
    storagePrefix: config.photoPrefix,
    corsOrigins: config.corsOrigins,
    authMode: auth.mode,
    forecast,
    features,
    alerts: {
      repo: alertsRepo,
      source: forecast ?? null,
      adminToken: config.alerts.adminToken,
      evaluating,
      // An announcement goes out now rather than at the next pass.
      kick: () => void evaluator.send(),
    },
    companion: {
      client,
      model: companion.model,
      effort: companion.effort,
      fake: companion.fake,
      trustClientClock: companion.fake,
      budget: createBudget({
        monthlyUsd: companion.monthlyBudgetUsd,
        ledger: sqliteLedger(db),
        model: companion.model,
      }),
    },
  });

  return {
    app,
    /** A pass of the alerts and the notifications, due every fifteen minutes. */
    evaluate: async () => {
      await Promise.all([
        evaluating && evaluator.pass(),
        notifier?.pass(),
        features.sessions &&
          settleAwards(sessions, new Date(), config.awardsFrom),
      ]);
    },
  };
}
