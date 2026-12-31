/** The email a video comes to the site's team in. */
import {
  linkRow,
  page,
  paragraph,
  rowsOf,
  type Letter,
} from "../../site/api/mail.js";
import type { VideoRow } from "./repo.js";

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
  phone: "where their phone was",
  spot: "where we ask riders to stand",
};

export function videoLetter(
  site: string,
  {
    video,
    spot,
    from,
    download,
    details,
  }: {
    video: Omit<VideoRow, "createdAt">;
    spot: string;
    from: string;
    /** Links that need no sign-in: to the video, and to everything kept with it. */
    download: string;
    details: string;
  },
): Letter {
  const rows: [string, string][] = [
    ["From", from],
    ["Filmed", `${when.format(video.filmedAt)} (${TIME_FROM[video.timeFrom]})`],
    ["Spot", spot],
    [
      "Where",
      `${video.lat.toFixed(5)}, ${video.lon.toFixed(5)} (${PLACE_FROM[video.placeFrom]})`,
    ],
  ];
  const { windKn, gustKn, note } = video.felt;
  const wind = [
    windKn === null ? null : `${windKn} kn`,
    gustKn === null ? null : `gusts ${gustKn} kn`,
  ].filter(Boolean);
  if (wind.length) rows.push(["It felt", wind.join(", ")]);
  if (note) rows.push(["Note", note]);
  const heading = `Webcam video for ${spot}`;
  const until = "Both links work for 30 days.";
  return {
    subject: heading,
    text: `${rows.map(([name, value]) => `${name}: ${value}`).join("\n")}\n\nDownload the video: ${download}\nIts details and the forecast then: ${details}\n\n${until}\n`,
    html: page(site, {
      heading,
      preview: `From ${from}`,
      body: `${rowsOf(rows)}
${linkRow(download, "Download the video")}
${linkRow(details, "Its details and the forecast then")}
${paragraph(until)}`,
    }),
  };
}
