export const commonCopy = {
  // force5/src/siteNav.ts
  windMap: "Wind map",
  marketplace: "Marketplace",
  community: "Community",
  useWithAI: "Use with AI",
  forecast: "Forecast",
  chart: "Chart",
  spotFinder: "Spot finder",
  yourSettings: "Your settings",
  settings: "Settings",
  help: "Help",
  aboutTheMap: "About the map",
  howTheStarsWork: "How the stars work",
  takeTheTour: "Take the tour",
  moreFromWingfoilIe: "More from wingfoil.ie",

  // shared/web/http.ts
  subjectIsNotRespondingRightNow:
    "{subject} is not responding right now. Try again in a moment.",
  thatDidNotWorkErrorStatus:
    "That did not work (error {status}). Try again in a moment.",
  subjectCouldNotBeReachedCheck:
    "{subject} could not be reached. Check your connection.",
  subjectCouldNotBeLoadedTry:
    "{subject} could not be loaded. Try again in a moment.",

  // shared/web/readingGlyphs.tsx
  stars: "Stars",
  wind: "Wind",
  direction: "Direction",
  models: "Models",
  sky: "Sky",
  rain: "Rain",
  tide: "Tide",
  current: "Current",
  waves: "Waves",
  period: "Period",

  // shared/web/riderSync.ts
  yourAccount: "Your account",

  // shared/web/useSpotCurrents.ts
  loadingTheCurrent: "Loading the current…",
  weCouldntLoadTheCurrent: "We couldn't load the current",

  // site/shared/validate.ts
  useAHandleOfAtLeast: "Use a handle of at least {handleMin} characters",
  keepYourHandleToHandleMaxCharacters:
    "Keep your handle to {handleMax} characters or fewer",
  useOnlyLowercaseLettersNumbersAnd:
    "Use only lowercase letters, numbers and hyphens",
  thatHandleIsReserved: "That handle is reserved",
  enterAPhoneNumberWithDigits:
    "Enter a phone number with digits, spaces or a leading +",
  useANameOfAtLeast: "Use a name of at least 2 characters",
  enterAValidEmailAddress: "Enter a valid email address",

  // ui/BeaufortGlyph.tsx
  forceForce: "Force {force}",

  // ui/ConfirmDialog.tsx
  cancel: "Cancel",

  // ui/Dialog.tsx
  close: "Close",

  // ui/Notice.tsx
  details: "Details",

  // ui/NumberField.tsx
  less: "Less",
  more: "More",

  // ui/Pager.tsx
  pages: "Pages",
  previous: "Previous",
  pagePageOfPages: "Page {page} of {pages}",
  next: "Next",

  // ui/SpotSearch.tsx
  enterOpensTheForecast: "Enter opens the forecast",
  spots: "Spots",
  yourSpots: "Your spots",
  youLookAt: "You look at",
  theSpotsCouldNotBeRead: "The spots could not be read just now.",
  loadingTheSpots: "Loading the spots…",
  n1Spot: "1 spot",
  countSpots: "{count} spots",
  noSpotsMatchWords: "No spots match “{words}”",
  searchSpots: "Search spots",
  clearTheSearch: "Clear the search",
  typeASpotsNameOrIts: "Type a spot’s name or its county.",

  // ui/StarGlyphs.tsx
  noStarsAtNight: "No stars at night",
  waveStars: "wave stars",
  stars2: "stars",
  countOf5Stars: "{count} of 5 {stars}",
  countTakenOff: ", {count} taken off",

  // ui/ThemeButton.tsx
  lightMode: "Light mode",
  darkMode: "Dark mode",

  // ui/TopBar.tsx
  wingfoilIeTheSpotFinder: "wingfoil.ie, the Spot finder",
  theFullChart: "The full chart",
  theListOfSpots: "The list of spots",
} as const;
