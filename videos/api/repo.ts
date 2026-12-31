/** Videos in the site's database (./schema.ts). */
import type { Db } from "../../market/api/src/db.js";
import type {
  FacingSource,
  Felt,
  PlaceSource,
  TimeSource,
  VideoFacts,
} from "../shared/types.js";
import type { VideoVerdict } from "../../points/shared/types.js";
import type { FilmedHour } from "./forecast.js";

export interface NewVideo {
  id: string;
  spotId: string;
  authorId: string;
  fileKey: string;
  bytes: number;
  filmedAt: Date;
  timeFrom: TimeSource;
  lat: number;
  lon: number;
  placeFrom: PlaceSource;
  facing: number | null;
  facingFrom: FacingSource | null;
  name: string | null;
  felt: Felt;
  file: VideoFacts;
  forecast: FilmedHour | null;
}
export interface VideoRow extends NewVideo {
  createdAt: Date;
  /** What the site's team made of it, null until they have looked. */
  verdict: VideoVerdict | null;
}

interface VideoRecord {
  id: string;
  spot_id: string;
  author_id: string;
  file_key: string;
  bytes: number;
  filmed_at: Date;
  time_from: TimeSource;
  lat: number;
  lon: number;
  place_from: PlaceSource;
  facing: number | null;
  facing_from: FacingSource | null;
  name: string | null;
  felt_wind: number | null;
  felt_gust: number | null;
  note: string | null;
  file: string;
  forecast: string | null;
  created_at: Date;
  verdict: VideoVerdict | null;
}

const video = (r: VideoRecord): VideoRow => ({
  id: r.id,
  spotId: r.spot_id,
  authorId: r.author_id,
  fileKey: r.file_key,
  bytes: r.bytes,
  filmedAt: r.filmed_at,
  timeFrom: r.time_from,
  lat: r.lat,
  lon: r.lon,
  placeFrom: r.place_from,
  facing: r.facing,
  facingFrom: r.facing_from,
  name: r.name,
  felt: { windKn: r.felt_wind, gustKn: r.felt_gust, note: r.note },
  file: JSON.parse(r.file) as VideoFacts,
  forecast: r.forecast === null ? null : (JSON.parse(r.forecast) as FilmedHour),
  createdAt: r.created_at,
  verdict: r.verdict,
});

export interface VideosRepo {
  /**
   * The author must already have a row in `users`. False when this file has
   * been sent already.
   */
  add(video: NewVideo): Promise<boolean>;
  get(id: string): Promise<VideoRow | null>;
  /** False when there is no such video. */
  judge(id: string, verdict: VideoVerdict): Promise<boolean>;
  /** Their account is being deleted. Answers which files went. */
  forget(userId: string): Promise<string[]>;
}

export function sqliteVideosRepo(
  sql: Db,
  now: () => Date = () => new Date(),
): VideosRepo {
  return {
    async add(v) {
      const rows = await sql`
        insert into videos
          (id, spot_id, author_id, file_key, bytes, filmed_at, time_from,
           lat, lon, place_from, facing, facing_from, name, felt_wind, felt_gust, note, file,
           forecast, created_at)
        values
          (${v.id}, ${v.spotId}, ${v.authorId}, ${v.fileKey}, ${v.bytes},
           ${v.filmedAt}, ${v.timeFrom}, ${v.lat}, ${v.lon}, ${v.placeFrom},
           ${v.facing}, ${v.facingFrom}, ${v.name},
           ${v.felt.windKn}, ${v.felt.gustKn}, ${v.felt.note},
           ${JSON.stringify(v.file)},
           ${v.forecast && JSON.stringify(v.forecast)}, ${now()})
        on conflict (file_key) do nothing
        returning id`;
      return rows.length > 0;
    },
    async get(id) {
      const rows = await sql<VideoRecord[]>`
        select * from videos where id = ${id}`;
      return rows.length ? video(rows[0]) : null;
    },
    async judge(id, verdict) {
      const rows = await sql`
        update videos set verdict = ${verdict} where id = ${id} returning id`;
      return rows.length > 0;
    },
    async forget(userId) {
      const rows = await sql<{ file_key: string }[]>`
        delete from videos where author_id = ${userId} returning file_key`;
      return rows.map((r) => r.file_key);
    },
  };
}
