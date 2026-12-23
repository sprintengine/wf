// spot/web/RiderSwitch.tsx
export const starsSetByYou = "Stars set by you";
export const ourStandardStars = "Our standard stars";
export const settings = "Settings";
export const whoseStarsUsingForecastWingSizesAre =
  "{whoseStars}, using {forecast}. Wing sizes are for {weight}. Change the stars in {settings}.";
export const model = "Model";
export const theWindAndTheStarsAre =
  "The wind and the stars are an average of all the forecast models. The more accurate ones count for more. The map shows {defaultModel}.";
export const theWindAndTheStarsUse =
  "The wind and the stars use the {model} forecast{thenAnother}.";
export const weightKg = "Weight (kg)";
export const yourWingsM = "Your wings (m²)";
export const weUseTheseToSuggestA =
  "We use these to suggest a wing size. They don’t change the stars. They are saved on this device.";

// spot/web/StarsPage.tsx
export const howTheStarsWork = "How the stars work";
export const starsShowYouHowGoodThe =
  "Stars show you how good the wind will be for riding. One star is poor and five stars is the best.";
export const countTheFilledStarsThatIs =
  "Count the filled stars. That is the rating. An empty star is one we took off because of strong gusts or the wind’s direction.";
export const aDotMeansTheWindIs =
  "A dot means the wind is too light or too strong to get that star.";
export const orangeWarning = "Orange warning";
export const whenMetEireannGivesAnOrange =
  "When Met Éireann gives an orange or red weather warning, we show the warning instead of stars.";
export const water = "Water";
export const whenPeopleAreToldNotTo =
  "When people are told not to swim at a beach near the spot, we show this instead of stars.";
export const dark = "Dark";
export const weDontGiveStarsBetweenSunset =
  "We don’t give stars between sunset and sunrise.";
export const whichForecastWeUse = "Which forecast we use";
export const aForecastModelIsAComputer =
  "A forecast model is a computer program that predicts the weather. We start you on HARMONIE, the one that Met Éireann uses. It has the most detail, but it only covers about two and a half days. For the days after that we use ECMWF, which covers fifteen days.";
export const yourStarsUseLeadTextYouCan =
  "Your stars use {leadText}. You can choose another model at the top of this page or in {settings}. If you choose Blend, your stars use an average of all the models.";
export const weAlsoShowYouWhatThe =
  "We also show you what the other models say. When they all agree, you can trust the forecast more. They don’t change your stars.";
export const howMuchWindSuitsYou = "How much wind suits you";
export const theSweetSpotIsTheWind =
  "The sweet spot is the wind that is just right for you. It gets five stars. We start everyone on {sweetLow} to {sweetHigh} knots. Under {min} knots is too light, and gusts over {max} knots are too strong. You can change these numbers in {settings}.";
export const asTheWindPicksUpThe =
  "As the wind picks up, the stars go up until you reach the sweet spot. When the wind gets stronger than that, they go down again.";
export const gusts = "Gusts";
export const aGustIsAShortBurst =
  "A gust is a short burst of stronger wind. Strong gusts make riding harder, so they can take stars off. Gusts up to {gustEaseKn} knots above the average wind don’t matter. If the gusts are too strong for you, there are no stars at all.";
export const windDirection = "Wind direction";
export const onshoreWindBlowsFromTheSea =
  "Onshore wind blows from the sea to the beach. Offshore wind blows from the beach out to sea. Offshore wind is dangerous: if you fall in or something breaks, it pushes you away from land. The arrows show where each wind would push you.";
export const offshoreWindNeverGetsAnyStars =
  "Offshore wind never gets any stars, because we don’t recommend going out in it. Cross-offshore wind loses one star, because it pushes you away from the beach at an angle. The other directions don’t lose any. You can change all of these except offshore in {settings}.";
export const whatElseChangesTheStars = "What else changes the stars";
export const seriousWarningsReplaceTheStarsNothing =
  "Serious warnings replace the stars. Nothing else on this list changes them.";
export const onASpotsPageTapAny =
  "On a spot’s page, tap any stars in the table to see why they were given.";
export const whichWing = "Which wing";
export const weUseYourWeightAndThe =
  "We use your weight and the wind speed to suggest a wing size. If you weigh 80\u00a0kg, that is about 5.5\u00a0m² at 15 knots, 4.5\u00a0m² at 20 knots and 3\u00a0m² at 30 knots.";
export const ifYouTellUsWhichWings =
  "If you tell us which wings you own, we pick the smallest one that is big enough. Your weight and your wings don’t change the stars.";
export const anExample = "An example";
export const hereIsHowWeWorkedOut =
  "Here is how we worked out the stars for one real time in the forecast.";
export const ours = "Ours";
export const yourOwn = "Your own";
export const stars = "Stars";
export const tooLight = "Too light";
export const sweetSpot = "Sweet spot";
export const tooMuch = "Too much";
export const you = "you";
export const allInKnotsTooMuchIs =
  "All in knots. “Too much” is the strongest gust you are happy with.";
export const light = "light";
export const tooLight2 = "too light";
export const much = "much";
export const tooMuch2 = "too much";
export const sweetSpot2 = "sweet spot";
export const withYourSettings = "with your settings";
export const withOurSettings = "with our settings";
export const starsForEachWindSpeedWhose =
  "Stars for each wind speed, {whose}: none below {lowest} kn, one at {oneStarFrom}, five from {fiveFrom} to {fiveTo} kn, one at {oneStarTo} kn, none from {tooStrong}.";
export const wind = "Wind";
export const orMore = " or more";
export const windKnOrMoreSteady = "{wind} kn{orMore}, steady";
export const windKnGustingGust = "{wind} kn gusting {gust}";
export const outlinedEmpty = " + {outlined} empty";
export const allInKnotsBeforeWeTake =
  "All in knots, before we take anything off for wind direction.";
export const onshore = "Onshore";
export const crossOnshore = "Cross-onshore";
export const crossShore = "Cross-shore";
export const crossOffshore = "Cross-offshore";
export const offshore = "Offshore";
export const noChange = "no change";
export const noStars = "no stars";
export const offStarS = "−{off}\u00a0star{s}";
export const whereEachWindCarriesYouFrom =
  "Where each wind carries you from the beach, measured from straight onshore: onshore within 30 degrees, in to the land; cross-onshore 30 to 70; cross-shore 70 to 110, along the beach; cross-offshore 110 to 150; offshore from 150 to 180, out to sea.";
export const sea = "Sea";
export const land = "Land";
export const beach = "beach";
export const anOrangeOrRedMetEireann = "An orange or red Met Éireann warning";
export const weShowTheWarningInstead = "we show the warning instead";
export const aYellowWarning = "A yellow warning";
export const peopleAreToldNotToSwim = "People are told not to swim there";
export const weShowTheNoticeInstead = "we show the notice instead";
export const anyOtherWaterQualityNotice = "Any other water quality notice";
export const theForecastModelsDisagree = "The forecast models disagree";
export const howFarUpwindYouCanRide = "How far upwind you can ride";
export const yourWeightOrYourWings = "Your weight or your wings";
export const ifWord = "If";
export const weCantShowAnExampleRight = "We can't show an example right now.";
export const weCouldntLoadTheForecastTry =
  "We couldn't load the forecast. Try again in a few minutes.";
export const thereIsNoDaytimeForecastFor =
  "There is no daytime forecast for {name} in the next two days, so we can’t show an example.";
export const seeTheFullForecastForName = "See the full forecast for {name}.";

// spot/web/ledger.ts
export const starsOf5PotentialTakenOff = "{stars} of 5, {potential} taken off";
export const starsOf5 = "{stars} of 5";
export const suggestedWingSize = "Suggested wing size";
export const yourWindSettings = "Your wind settings";
export const ourWindSettings = "Our wind settings";
export const rating = "Rating";
export const windDirectionDirection = "Wind direction: {direction}";
export const gustsOfGustsKnOverYour =
  "Gusts of {gusts} kn, over your limit of {limit} kn";
export const averageWindOfWindKnKn = "Average wind of {windKn} kn";
export const potentialStarS = "{potential} star{s}";
export const gustsOfGustsKnTooStrong = "Gusts of {gusts} kn, too strong";
export const noGustForecast = "No gust forecast";
export const gustsOfGustKnKn = "Gusts of {gustKn} kn";
export const weDontKnowWhichWayThis =
  "We don't know which way this beach faces";
export const theForecastModelsDifferALittle =
  "The forecast models differ a little";
