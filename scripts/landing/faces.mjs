/**
 * The faces of the made-up riders in the landing page's pictures
 * (shots.mjs): a creature of the coast for each, drawn on a circle's square.
 */
const eye = (x, y, r = 5) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#14141a"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.35}" r="${r * 0.32}" fill="#fff"/>`;
const smile = (x, y, w = 8, ink = "#14141a") =>
  `<path d="M${x - w} ${y}q${w} ${w} ${w * 2} 0" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`;

const FACES = {
  // A puffin.
  Tadhg: `<rect width="100" height="100" fill="#7cc6e8"/><path d="M14 100V56a36 36 0 0 1 72 0v44z" fill="#1c1d26"/><ellipse cx="36" cy="52" rx="17" ry="19" fill="#fff"/><ellipse cx="64" cy="52" rx="17" ry="19" fill="#fff"/><path d="M50 46c13 4 17 14 14 24-4 8-24 8-28 0-3-10 1-20 14-24z" fill="#ff7a2f"/><path d="M37 60c8-5 18-5 26 0" fill="none" stroke="#ffd23f" stroke-width="5"/>${eye(34, 46)}${eye(66, 46)}`,
  // A seal.
  Saoirse: `<rect width="100" height="100" fill="#ffb3c7"/><path d="M12 100c0-52 10-76 38-76s38 24 38 76z" fill="#8a94a6"/><ellipse cx="41" cy="66" rx="13" ry="11" fill="#c9d0db"/><ellipse cx="59" cy="66" rx="13" ry="11" fill="#c9d0db"/><ellipse cx="50" cy="57" rx="7" ry="5" fill="#14141a"/><path d="M30 66 12 62M30 71l-17 3M70 66l18-4M70 71l17 3" stroke="#f3f5f8" stroke-width="2" stroke-linecap="round"/>${eye(33, 45, 7)}${eye(67, 45, 7)}`,
  // An octopus.
  Niamh: `<rect width="100" height="100" fill="#ffd66b"/><path d="M20 58C14 26 32 14 50 14s36 12 30 44c4 14 12 14 14 26-10 6-16-2-20-8 0 10 2 16-6 20-8-2-8-12-10-18-2 8 0 18-8 20-8-2-6-12-8-20-2 6-2 16-10 18-8-4-6-10-6-20-4 6-10 14-20 8 2-12 10-12 14-26z" fill="#c85cf0"/><circle cx="34" cy="30" r="4" fill="#e3a4fb"/><circle cx="45" cy="23" r="3" fill="#e3a4fb"/>${eye(39, 48, 6)}${eye(61, 48, 6)}${smile(50, 60, 6)}`,
  // A crab.
  Oisín: `<rect width="100" height="100" fill="#9be3cf"/><path d="M22 52C8 46 6 30 16 20c0 8 4 10 8 10 0-6 2-10 6-12 6 12 2 24-4 32zM78 52c14-6 16-22 6-32 0 8-4 10-8 10 0-6-2-10-6-12-6 12-2 24 4 32z" fill="#e8432e"/><path d="M39 46V32M61 46V32" stroke="#e8432e" stroke-width="5"/><ellipse cx="50" cy="66" rx="35" ry="24" fill="#f4573f"/><circle cx="39" cy="31" r="8" fill="#fff"/><circle cx="61" cy="31" r="8" fill="#fff"/>${eye(39, 31, 4.5)}${eye(61, 31, 4.5)}${smile(50, 66, 9)}`,
  // A whale.
  Gráinne: `<rect width="100" height="100" fill="#ffc6a1"/><path d="M50 26V14M50 18c-3-9-12-9-15-4M50 18c3-9 12-9 15-4" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M8 100V68c0-26 18-42 42-42s42 16 42 42v32z" fill="#2f6fde"/><path d="M20 100c0-18 12-28 30-28s30 10 30 28z" fill="#dbe8ff"/><path d="M36 100V76M50 100V72M64 100V76" stroke="#a9c5f5" stroke-width="2.5"/>${eye(27, 60)}${eye(73, 60)}`,
  // An oystercatcher.
  Fionn: `<rect width="100" height="100" fill="#c3b5ff"/><path d="M18 100V52a32 32 0 0 1 64 0v48z" fill="#17181f"/><path d="M18 100V84c20 10 44 10 64 0v16z" fill="#fff"/><path d="M43 54h14l-5 38h-4z" fill="#ff5a26"/><circle cx="35" cy="46" r="9" fill="#ff5a26"/><circle cx="65" cy="46" r="9" fill="#ff5a26"/>${eye(35, 46)}${eye(65, 46)}`,
  // A turtle.
  Clodagh: `<rect width="100" height="100" fill="#ffe08f"/><path d="M4 100c0-34 20-48 46-48s46 14 46 48z" fill="#2c7a57"/><path d="M50 52v48M22 62l14 38M78 62 64 100" stroke="#1f5b40" stroke-width="4"/><path d="M24 48a26 27 0 0 1 52 0c0 18-12 28-26 28S24 66 24 48z" fill="#7ccf6b"/>${eye(38, 44, 6)}${eye(62, 44, 6)}${smile(50, 60, 8)}`,
  // A starfish.
  Lorcan: `<rect width="100" height="100" fill="#5a7bf0"/><path d="M50 8c7 0 11 26 16 30s28 2 30 9-19 21-21 28 9 24 3 28-22-10-28-10-22 14-28 10 5-21 3-28S2 54 4 47s25-5 30-9S43 8 50 8z" fill="#ff8a4c"/><g fill="#ffc08f"><circle cx="50" cy="22" r="3"/><circle cx="20" cy="49" r="3"/><circle cx="80" cy="49" r="3"/><circle cx="32" cy="82" r="3"/><circle cx="68" cy="82" r="3"/></g>${eye(41, 50, 5.5)}${eye(59, 50, 5.5)}${smile(50, 62, 7)}`,
};

/** A rider's face, as the address of a picture. */
export const faceOf = (name) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${FACES[name] ?? ""}</svg>`,
  )}`;
