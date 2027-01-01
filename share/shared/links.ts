/** Where the picture of a shared page is (share/api/share.ts draws it). */
const PICTURES = "/share/";

export const spotPicture = (id: string, day?: string | null) =>
  `${PICTURES}spot/${encodeURIComponent(id)}.png${day ? `?day=${day}` : ""}`;
export const eventPicture = (id: string) => `${PICTURES}event/${id}.png`;
export const activityPicture = (id: string) => `${PICTURES}activity/${id}.png`;
export const awardPicture = (id: string) => `${PICTURES}award/${id}.png`;
export const lostFoundPicture = (id: string) =>
  `${PICTURES}lost-found/${id}.png`;
