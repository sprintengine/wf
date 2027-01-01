/** The email a video comes to the site's team in. */
import { PLACES } from "../../alerts/api/forecast.js";
import { distanceKm } from "../../mcp/api/forecast.js";
import {
  linkRow,
  page,
  paragraph,
  rowsOf,
  type Letter,
} from "../../site/api/mail.js";
import {
  VIDEO_VERDICTS,
  isWebcam,
  WORTH,
  type VideoVerdict,
} from "../../points/shared/types.js";
import type { NewVideo } from "./repo.js";

const when = new Intl.DateTimeFormat("en-IE", {
  timeZone: "Europe/Dublin",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZoneName: "short",
});

const TIME_FROM = { file: "from the video", rider: "typed in" };
const PLACE_FROM = {
  file: "from the video",
  rider: "a pin they placed",
  spot: "where we put the pin",
};
const FACING_FROM = {
  file: "from the video",
  compass: "the phone’s compass",
  rider: "turned by them",
  sea: "our guess, out to sea",
};

/** How far a video was filmed from the point of the spot it is kept under. */
export function kmFromSpot(spotId: string, at: { lat: number; lon: number }) {
  const spot = PLACES.get(spotId);
  return spot ? distanceKm(spot, at) : Infinity;
}

export function videoLetter(
  site: string,
  {
    video,
    spot,
    from,
    download,
    details,
    award,
  }: {
    video: NewVideo;
    spot: string;
    from: string;
    /** Links that need no sign-in: to the video, and to everything kept with it. */
    download: string;
    details: string;
    /** ...and to the page that says what it is worth. */
    award: string;
  },
): Letter {
  const km = kmFromSpot(video.spotId, video);
  const rows: [string, string][] = [
    ["From", from],
    ["Filmed", `${when.format(video.filmedAt)} (${TIME_FROM[video.timeFrom]})`],
    ["Spot", km < 2 ? spot : `${spot}, ${Math.round(km)} km away`],
    [
      "Where",
      `${video.lat.toFixed(5)}, ${video.lon.toFixed(5)} (${PLACE_FROM[video.placeFrom]})`,
    ],
  ];
  if (video.facing !== null)
    rows.push([
      "Looking",
      `${Math.round(video.facing)}°${video.facingFrom ? ` (${FACING_FROM[video.facingFrom]})` : ""}`,
    ]);
  if (video.name) rows.push(["Name", video.name]);
  const { windKn, gustKn, note } = video.felt;
  const wind = [
    windKn === null ? null : `${windKn} kn`,
    gustKn === null ? null : `gusts ${gustKn} kn`,
  ].filter(Boolean);
  if (wind.length) rows.push(["It felt", wind.join(", ")]);
  if (note) rows.push(["Note", note]);
  const heading = `Webcam video for ${spot}`;
  const until = "The links work for 30 days.";
  return {
    subject: heading,
    text: `${rows.map(([name, value]) => `${name}: ${value}`).join("\n")}\n\nDownload the video: ${download}\nIts details and the forecast then: ${details}\nGive points for it: ${award}\n\n${until}\n`,
    html: page(site, {
      heading,
      preview: `From ${from}`,
      body: `${rowsOf(rows)}
${linkRow(download, "Download the video")}
${linkRow(details, "Its details and the forecast then")}
${linkRow(award, "Give points for it")}
${paragraph(until)}`,
    }),
  };
}

const VERDICT: Record<VideoVerdict, string> = {
  webcam: "Webcam video",
  "webcam-grey": "Webcam video, grey day",
  conditions: "Shows the conditions",
  none: "Not for us",
};

/** Where the email's last link goes: what the video is worth, one press each. */
export const awardPage = (
  site: string,
  { spot, verdict }: { spot: string; verdict: VideoVerdict | null },
) =>
  page(site, {
    heading: `Points for ${spot}`,
    preview: "",
    body: `<form method="post">${VIDEO_VERDICTS.map(
      (v) =>
        `<button name="verdict" value="${v}" aria-pressed="${v === verdict}" style="display:block;width:100%;margin:12px 0 0;padding:14px 18px;border:2px solid ${v === verdict ? "#ff5aae" : "#8b8b94"};border-radius:12px;background:transparent;color:#f2f2f4;font:600 16px/22px Inter,Arial,sans-serif;text-align:left;cursor:pointer">${VERDICT[v]}, ${WORTH.video[v]} points${isWebcam(v) ? ` if it’s their first, or ${WORTH.anotherWebcam}` : ""}${v === verdict ? " ✓" : ""}</button>`,
    ).join("")}</form>`,
  });
