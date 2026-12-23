export const assistantCopy = {
  // companion/web/Companion.tsx
  openCompanionNameNameHasANudgeStars:
    "Open {companionName}: {name} has a {nudgeStars}-star window, {local}",
  closeCompanionName: "Close {companionName}",
  openCompanionNameYourWingFoilingBuddy:
    "Open {companionName}, your wing-foiling buddy",
  restingUntilNextMonth: "Resting until next month",
  notAvailableRightNow: "Not available right now",
  checkingTheForecast: "Checking the forecast…",
  yourWingFoilingBuddy: "Your wing-foiling buddy",
  newChat: "New chat",
  companionNameIsResting: "{companionName} is resting",
  companionNameIsAsleep: "{companionName} is asleep",
  forecastsCanBeWrongAlwaysLook:
    "Forecasts can be wrong. Always look at the water before you go out.",
  andIsBackOnBack: "and is back on {back}",
  hesAnsweredAllHeCanThis:
    "He’s answered all he can this month{andBackOn}. Until then, you can ask Claude, ChatGPT or another AI app. They can use the same forecast.",
  useWingfoilIeWithYourAI: "Use wingfoil.ie with your AI",
  companionNameIsNotAvailable: "{companionName} is not available",
  youCantAskQuestionsRightNow:
    "You can’t ask questions right now. The map, the forecast and the stars all still work.",
  wheresBestTomorrow: "Where's best tomorrow?",
  isSpotNameOnThisWeekend: "Is {spotName} on this weekend?",
  wheresGoodThisWeekend: "Where's good this weekend?",
  whatWingShouldITake: "What wing should I take?",
  updateMyRiderProfile: "Update my rider profile",
  setUpMyRiderProfile: "Set up my rider profile",
  whereDoYouWantToGo: "Where do you want to go?",
  askMeWhereAndWhenTo:
    "Ask me where and when to go. I check the forecast, give you stars for the best times, and can show you on the map.",
  suggestions: "Suggestions",
  headsUp: "Heads up:",
  atName: "at {name}",
  companionNameSaid: "{companionName} said",
  conversationWithCompanionName: "Conversation with {companionName}",
  youSaid: "You said",
  companionNameIsThinking: "{companionName} is {thinking}…",

  // companion/web/Composer.tsx
  askCompanionNameAboutTheWind: "Ask {companionName} about the wind…",
  messageCompanionName: "Message {companionName}",
  send: "Send",

  // companion/web/ProposalCard.tsx
  riderProfileProposal: "Rider profile proposal",
  riderProfile: "Rider profile",
  weUseYourProfileToSuggest: "We use your profile to suggest wing sizes.",
  confirm: "Confirm",
  notNow: "Not now",
  savedRider: "Saved: {rider}",
  notSaved: "Not saved.",

  // companion/web/SpotCard.tsx
  showNameOnTheMap: "Show {name} on the map",
  showOnMap: "Show on map",
  wind: "Wind",
  gustingGustKn: ", gusting {gust_kn}",
  windKnotsGusts: "{wind} knots{gusts}",
  from: "From",
  yourWing: "Your wing",
  wing: "Wing",
  otherWindows: "Other windows",
  showNameAtLocalStarsStars: "Show {name} at {local}, {stars} stars",
  spotPage: "Spot page",

  // companion/web/ToolChips.tsx
  whatCompanionNameLookedUp: "What {companionName} looked up",
  inProgress: " (in progress)",

  // companion/web/chat.ts
  thisAnswerWasInterrupted: "This answer was interrupted.",

  // companion/web/mood.ts
  stokedAboutAGoodWindow: "stoked about a good window",

  // companion/web/useCompanion.ts
  theAnswerWasCutOffTry: "The answer was cut off. Try again.",
} as const;
