/**
 * Configuration, read once from the environment and validated up front so a
 * misconfigured service fails at boot rather than on the first request.
 */
import { createHmac } from "node:crypto";
import { FIRST_MONTH } from "../../../sessions/shared/awards.js";
import { isPriced } from "../../../companion/api/budget.js";

export type AuthMode = "clerk" | "dev";
export type CompanionEffort = "low" | "medium" | "high" | "xhigh" | "max";
const EFFORTS: readonly CompanionEffort[] = [
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

/**
 * The parts of the site that are switched on. Each is off unless its variable
 * is "1" (FEATURE_GUST, FEATURE_MARKET, FEATURE_COMMUNITY); the website has
 * the same switches at build time (VITE_FEATURE_*, shared/web/features.ts).
 * FEATURE_ALERTS is the app's star-condition alerts (alerts/README.md);
 * FEATURE_COMMENTS the comments (comments/api);
 * FEATURE_LOST_FOUND lost and found (lostfound/api); FEATURE_SESSIONS the
 * sessions riders save, their profiles, friends and the leaderboards
 * (sessions/api, friends/api); FEATURE_EVENTS events on the map (events/api); FEATURE_POINTS what riders earn for helping (points/api).
 */
export interface Features {
  gust: boolean;
  market: boolean;
  community: boolean;
  alerts: boolean;
  comments: boolean;
  lostFound: boolean;
  events: boolean;
  sessions: boolean;
  points: boolean;
}

export interface Config {
  production: boolean;
  publicUrl: string;
  corsOrigins: string[] | "*";
  /** The website (SITE_URL), where it is known. */
  siteUrl: string | null;
  /**
   * The site root the MCP endpoint reads published forecasts from
   * (FORECAST_BASE_URL, e.g. https://wingfoil.ie/). Null reads the checkout's
   * `public/` in development and leaves /api/mcp off in production.
   */
  forecastBaseUrl: string | null;
  features: Features;
  /**
   * Gust, the in-app companion (companion/api). With no API key and no fake it
   * is asleep: /api/companion/chat answers 503 not_configured.
   */
  companion: {
    apiKey: string | null;
    model: string;
    /** output_config.effort per model call; low keeps a chat quick. */
    effort: CompanionEffort;
    /** The scripted fake model (COMPANION_FAKE=1): development and e2e only. */
    fake: boolean;
    /**
     * US dollars Gust may spend a calendar month (COMPANION_MONTHLY_BUDGET_USD).
     * Required with a real key; null only for the fake.
     */
    monthlyBudgetUsd: number | null;
  };
  /** Star-condition alerts (alerts/api), with FEATURE_ALERTS=1. */
  alerts: {
    /** ALERTS_EVALUATE=1: rules are evaluated and sent, not only kept. */
    evaluate: boolean;
    /** ALERTS_ADMIN_TOKEN: the release pipeline's bearer token for /api/alerts/announce. */
    adminToken: string | null;
    /** EXPO_ACCESS_TOKEN: sent to Expo's push service when push security is on. */
    expoAccessToken: string | null;
  };
  /**
   * SITE_STAFF: the Clerk user ids of the site's team, separated by commas.
   * Whoever is on it is staff, and nobody else is.
   */
  staff: string[];
  /** AWARDS_FROM: the first month that is won, YYYY-MM. Only a test sets it. */
  awardsFrom: string;
  auth: {
    mode: AuthMode;
    clerkSecretKey: string | null;
    clerkJwtKey: string | null;
    authorizedParties: string[];
  };
  /**
   * The site's own emails (site/api/clerkMail.ts): what Clerk signs its calls
   * with (CLERK_WEBHOOK_SIGNING_SECRET), the website they link to (SITE_URL)
   * and where a reply goes (CONTACT_EMAIL). Null without the secret: Clerk
   * then sends the codes itself, and nobody gets a welcome. On trial, for the
   * team alone, until FEATURE_MAIL is on.
   */
  mail: {
    signingSecret: string;
    siteUrl: string;
    replyTo: string | null;
    trialFor: string[] | null;
  } | null;
  /** The first part of the marketplace's picture keys. */
  photoPrefix: string;
  /** What signs the links pictures are uploaded with. */
  uploadSecret: string;
}

function list(value: string | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function loadConfig(
  env: Record<string, string | undefined> = process.env,
): Config {
  const production = env.NODE_ENV === "production";
  const publicUrl = (
    env.MARKET_PUBLIC_URL ?? `http://127.0.0.1:${env.PORT ?? 8787}`
  ).replace(/\/$/, "");

  const authMode: AuthMode = env.MARKET_AUTH_MODE === "dev" ? "dev" : "clerk";
  if (authMode === "dev" && production) {
    throw new Error(
      "MARKET_AUTH_MODE=dev accepts unsigned identities and is refused in production",
    );
  }
  const clerkSecretKey = env.CLERK_SECRET_KEY ?? null;
  const clerkJwtKey = env.CLERK_JWT_KEY ?? null;
  if (authMode === "clerk" && !clerkSecretKey) {
    throw new Error("CLERK_SECRET_KEY is required unless MARKET_AUTH_MODE=dev");
  }

  const corsList = list(env.MARKET_CORS_ORIGINS);
  const corsOrigins: string[] | "*" = corsList.length
    ? corsList
    : production
      ? []
      : "*";
  if (production && corsOrigins.length === 0) {
    throw new Error(
      "MARKET_CORS_ORIGINS must name the website origin(s) in production",
    );
  }

  const forecastBaseUrl = env.FORECAST_BASE_URL?.trim() || null;
  if (forecastBaseUrl && !/^https?:\/\//.test(forecastBaseUrl)) {
    throw new Error("FORECAST_BASE_URL must be an http(s) URL");
  }

  const companionFake = env.COMPANION_FAKE === "1";
  if (companionFake && production) {
    throw new Error(
      "COMPANION_FAKE answers with a scripted model and is refused in production",
    );
  }
  const effort = (env.COMPANION_EFFORT?.trim() || "low") as CompanionEffort;
  if (!EFFORTS.includes(effort)) {
    throw new Error(`COMPANION_EFFORT must be one of ${EFFORTS.join(", ")}`);
  }

  const features: Features = {
    gust: env.FEATURE_GUST === "1",
    market: env.FEATURE_MARKET === "1",
    community: env.FEATURE_COMMUNITY === "1",
    alerts: env.FEATURE_ALERTS === "1",
    comments: env.FEATURE_COMMENTS === "1",
    lostFound: env.FEATURE_LOST_FOUND === "1",
    events: env.FEATURE_EVENTS === "1",
    sessions: env.FEATURE_SESSIONS === "1",
    points: env.FEATURE_POINTS === "1",
  };

  const adminToken = env.ALERTS_ADMIN_TOKEN?.trim() || null;
  if (adminToken && adminToken.length < 24) {
    throw new Error("ALERTS_ADMIN_TOKEN must be at least 24 characters");
  }

  const apiKey = env.ANTHROPIC_API_KEY?.trim() || null;
  const model = env.COMPANION_MODEL?.trim() || "claude-haiku-5-5";
  const budgetText = env.COMPANION_MONTHLY_BUDGET_USD?.trim();
  const monthlyBudgetUsd = budgetText ? Number(budgetText) : null;
  if (
    monthlyBudgetUsd !== null &&
    !(Number.isFinite(monthlyBudgetUsd) && monthlyBudgetUsd >= 0)
  ) {
    throw new Error(
      "COMPANION_MONTHLY_BUDGET_USD must be a number of US dollars, e.g. 200",
    );
  }
  // A real key spends real money: Gust does not wake on one without a cap he
  // can keep to.
  if (features.gust && apiKey && !companionFake) {
    if (monthlyBudgetUsd === null)
      throw new Error(
        "COMPANION_MONTHLY_BUDGET_USD is required when FEATURE_GUST=1 with an ANTHROPIC_API_KEY",
      );
    if (!isPriced(model))
      throw new Error(
        `COMPANION_MODEL ${model} has no price in companion/api/budget.ts, so its spend cannot be capped`,
      );
  }

  const signingSecret = env.CLERK_WEBHOOK_SIGNING_SECRET?.trim() || null;
  const siteUrl = env.SITE_URL?.trim().replace(/\/$/, "") || null;
  if (signingSecret && !siteUrl)
    throw new Error("CLERK_WEBHOOK_SIGNING_SECRET needs SITE_URL beside it");

  return {
    production,
    publicUrl,
    siteUrl,
    corsOrigins,
    forecastBaseUrl,
    features,
    companion: {
      apiKey,
      model,
      effort,
      fake: companionFake,
      monthlyBudgetUsd,
    },
    alerts: {
      evaluate: env.ALERTS_EVALUATE === "1",
      adminToken,
      expoAccessToken: env.EXPO_ACCESS_TOKEN?.trim() || null,
    },
    staff: list(env.SITE_STAFF),
    awardsFrom: env.AWARDS_FROM ?? FIRST_MONTH,
    auth: {
      mode: authMode,
      clerkSecretKey,
      clerkJwtKey,
      authorizedParties: list(env.CLERK_AUTHORIZED_PARTIES),
    },
    mail:
      signingSecret && siteUrl
        ? {
            signingSecret,
            siteUrl,
            replyTo: env.CONTACT_EMAIL?.trim() || null,
            trialFor: env.FEATURE_MAIL === "1" ? null : list(env.SITE_STAFF),
          }
        : null,
    photoPrefix: "market",
    // Made from the one secret there already is, so there is not a second to keep.
    uploadSecret: createHmac("sha256", clerkSecretKey ?? "development")
      .update("picture uploads")
      .digest("hex"),
  };
}
