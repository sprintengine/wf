/**
 * The privacy policy, at /privacy: what the site does with a visitor's data,
 * as the code does it, and nothing it does not.
 *
 * - No cookies of our own and no adverts. Cloudflare Web Analytics is switched
 *   on in its dashboard, which adds its script to the pages it sends: nothing
 *   in this repository shows it. While the marketplace and the community
 *   are both switched off (shared/web/features.ts) there is no sign-in
 *   either, and the page says so. A build with either on says what an account
 *   keeps instead: `ACCOUNTS` picks, so the page is never ahead of the site.
 * - An account: the nickname (site/api/users.ts), the sign-in at Clerk
 *   (site/api/identity.ts, which reads neither a real name nor a photo), what
 *   is written, and what deleting it does (site/api/forget.ts).
 * - What the browser keeps, in localStorage: the theme (shared/web/theme.ts),
 *   the settings and the rider (force5/src/prefs.ts), starred and recent spots
 *   (shared/web/favourites.ts), what a phone that gets notifications was set
 *   up with (shared/web/push.ts), the place "Use my location" found
 *   (src/finder/location.ts), the map's last view and layers (src/lastView.ts,
 *   src/App.tsx), when each forecast file was last read
 *   (force5/src/lastRead.ts), what the community, the marketplace and the
 *   leaderboards last answered (shared/web/remembered.ts) and what an @ in a comment offers
 *   (shared/web/mentionList.ts). Signed in, the star ratings and the starred
 *   spots are sent to the account (shared/web/useRiderSync.tsx); nothing else.
 *   The service worker keeps the site's own page (public/sw.js).
 * - Notifications (notifications/): what is kept, for KEPT_DAYS, and the
 *   address a browser gives for being told with the site closed.
 * - Requests: the site and its forecast files on Cloudflare, the map's tiles
 *   and lettering from OpenFreeMap (force5/src/chartStyle.ts). Fonts and
 *   logos are the site's own.
 * - The AI connection (mcp/api/server.ts) keeps no session and writes no log
 *   of its own; WebMCP (mcp/web/webmcp.ts) hands an agent in the visitor's
 *   own browser their starred and recent spots, and sends nothing to us.
 * - The phone app (mobile/) and its alerts (alerts/) are described for when
 *   the app is out; the retention is alerts/api/repo-pg.ts `prune`.
 *
 * Who is responsible and how to reach them come from the build (./owner.ts).
 * Who hosts the accounts is in brackets marked OWNER, to fill in before a
 * section with accounts is switched on. No build without one shows them.
 */
import { KEPT_DAYS } from "../../notifications/shared/types";
import { AI_HREF, hasNotifications } from "../../force5/src/siteNav";
import { FEATURES } from "../../shared/web/features";
import { Heading, Link } from "../../ui";
import { Contact } from "./Contact";
import { CONTACT_EMAIL, RUN_BY } from "./owner";
import { List, P, Section, Strong, Updated } from "./parts";
import { BRAND } from "../../site/shared/brand";

/** Ireland's data protection authority, where anyone can complain. */
const DPC = "https://www.dataprotection.ie";

/** Whether this build has anything to sign in to. */
const ACCOUNTS =
  FEATURES.market ||
  FEATURES.community ||
  FEATURES.comments ||
  FEATURES.lostFound ||
  FEATURES.events ||
  FEATURES.sessions;

export function PrivacyPage() {
  return (
    <>
      <Heading
        level="page"
        lead={
          ACCOUNTS
            ? `What ${BRAND.name} knows about you, which is very little. The forecast needs no account, an account needs no real name, and there are no adverts.`
            : `What ${BRAND.name} knows about you, which is very little. Your settings stay on your phone or computer, and there are no accounts or adverts.`
        }
      >
        Privacy
      </Heading>
      <Updated>1 January 2027</Updated>

      <Section title="In short">
        <List>
          {ACCOUNTS ? (
            <>
              <li>
                You can read everything on the site without an account. You need
                one to post, to sell or to contact a seller.
              </li>
              <li>
                You go by a nickname. We never ask for your real name or your
                phone number.
              </li>
              <li>
                You can delete your account yourself, at any time, from your
                {FEATURES.community ? " profile" : " account page"}.
              </li>
              <li>
                We show no adverts, and the only cookies are the ones that keep
                you signed in.
              </li>
            </>
          ) : (
            <>
              <li>You do not need an account, and you cannot sign in.</li>
              <li>We use no cookies and show no adverts.</li>
            </>
          )}
          <li>
            We count visits with a tool that does not use cookies and does not
            work out who you are.
          </li>
          <li>
            {" "}
            Your settings, your starred spots and your location stay on your own
            device. We never receive them
            {FEATURES.comments &&
              ", except where a video you send us was filmed"}
            .
          </li>
          <li>
            Like every website, the companies that deliver the site and its map
            see the technical details of each request, such as your IP address.
            They are named below.
          </li>
        </List>
      </Section>

      <Section title="Who is responsible">
        <P>
          {RUN_BY}, who is responsible for what it does with your data. For any
          question about your privacy, <Contact />.
        </P>
      </Section>

      <Section title="What stays on your device">
        <P>
          To remember your choices from one visit to the next, the site saves
          them in your browser's own storage on your phone or computer. This is
          not a cookie, and nothing in it is sent to us or to anyone else
          {ACCOUNTS &&
            ", except your own star ratings and the spots you starred, if you are signed in"}
          . It holds:
        </P>
        <List>
          <li>whether you chose the light or the dark look;</li>
          <li>
            your settings, such as units and forecast models, the map's layers,
            and the last place you looked at on the map;
          </li>
          <li>
            your weight, wing sizes and your own star ratings, if you set them;
          </li>
          <li>
            the spots you starred, and the spots you opened most recently, up to
            60, so the site can show your usual spots first;
          </li>
          <li>
            the last forecast of the spots you opened, up to 12, so their pages
            open faster the next time;
          </li>
          <li>
            when the map's forecast was last read, and a copy of the site's own
            page, so the site opens at once, and without a connection;
          </li>
          {(FEATURES.community || FEATURES.market || FEATURES.sessions) && (
            <li>
              what the last pages you opened of the community, the marketplace
              and the leaderboards said, for three days or until you sign out;
            </li>
          )}
          <li>your location, if you pressed "Use my location";</li>
          {FEATURES.comments && (
            <li>
              if you are signed in, the list of what you can mention in a
              comment, your own activities among it, until you sign out;
            </li>
          )}
        </List>
        <P>
          To remove all of it, clear this site's data in your browser's
          settings. The site then starts again as it was on your first visit.
        </P>
      </Section>

      <Section title="Your location">
        <P>
          The site only asks for your location when you press "Use my location"
          {FEATURES.comments && " or add a webcam"}, and your browser asks for
          your permission first. Your location is used on your device to put the
          nearest spots first and to show where you are on the map. It is never
          sent to us
          {FEATURES.comments && ", except where a video you send was filmed"}.
          You can take the permission back at any time in your browser's
          settings.
        </P>
        <P>
          As with any online map, the pieces of the map for the area you are
          looking at are downloaded from OpenFreeMap (see below), so they show
          which part of the map you are viewing, but not who you are.
        </P>
      </Section>

      <Section title="Who handles your requests">
        <P>
          When you open a page, your browser asks these companies for it. Each
          of them receives your IP address (the number that identifies your
          internet connection), your browser's name and version, and the address
          of what it asks for, because that is how the internet delivers a page.
        </P>
        <List>
          <li>
            <Strong>Cloudflare</Strong> hosts the site, the forecast files and
            the connection for AI apps, and protects them from attacks.
            Cloudflare may keep records of requests for a short time for
            security and to keep the service running. Some of that happens in
            the United States, under the EU-US Data Privacy Framework.
          </li>
          <li>
            <Strong>OpenFreeMap</Strong> supplies the map itself: its tiles and
            the lettering of its place names. Its map data comes from
            OpenStreetMap.
          </li>
        </List>
        <P>
          The site's fonts, logos and pictures come from {BRAND.name} itself,
          not from other companies.
        </P>
      </Section>

      <Section title="Counting visits">
        <P>
          We use Cloudflare Web Analytics to see how many people visit, which
          pages they open and how fast the pages load. For that, a small script
          from Cloudflare may run on the page. It tells Cloudflare which page
          you opened, and Cloudflare can see the kind of browser you use and the
          country you are in.
        </P>
        <P>
          Cloudflare says it uses no cookies for this, keeps nothing on your
          device, and does not use your IP address or your browser's details to
          recognise you. We see only totals, never one person's visits. An ad
          blocker can stop the script, and the site works just as well without
          it.
        </P>
      </Section>

      <Section title={`Using ${BRAND.name} in an AI app`}>
        <P>
          When you add {BRAND.name} to an AI app from{" "}
          <Link href={AI_HREF}>Use with AI</Link>, your conversations happen in
          that app, under its own maker's privacy policy, not ours. When you ask
          about the wind, the app asks our forecast for the spots, times and
          conditions it needs. It may also send a county or a place to search
          near, which can be where you are, if you told the app.
        </P>
        <P>
          We do not keep these questions: the connection keeps no record of who
          asked what, and it needs no account. Cloudflare handles each request
          as described above.
        </P>
        <P>
          Some browsers let an AI assistant work inside the page you have open.
          In those browsers, the site lets that assistant read the forecast, the
          spot you have open, and your starred and recent spots, so you can ask
          it about "my spots". This happens inside your own browser, and nothing
          about it is sent to us.
        </P>
      </Section>

      <Section title="When you contact us">
        <P>
          If you report a problem on GitHub, as our support page suggests,
          GitHub's own privacy statement applies, and what you write there is
          public.{" "}
          {CONTACT_EMAIL &&
            "If you email us instead, we keep your message and your address only for as long as we need them to deal with what you asked."}
        </P>
      </Section>

      {ACCOUNTS ? (
        <Accounts />
      ) : (
        <Section title="Parts of the site that are not open yet">
          <P>
            The code for {BRAND.name} includes a marketplace for second-hand
            gear, a community forum, accounts and a chat assistant. None of
            these is open on {BRAND.name} today, and none of them collects
            anything. If we open any of them, we will update this policy first
            to say what it keeps and why.
          </P>
        </Section>
      )}

      <Section title="The phone app">
        <P>
          The {BRAND.name} phone app is not available yet. When it is, it will
          keep your settings and starred spots on your phone, just as the site
          does, and will ask for your location only to find the spots near you.
        </P>
        <P>
          If you turn on wind alerts in the app, our alert service keeps what it
          needs to send them: a random code for your phone (no name or email),
          the address your phone's notification service gives it, your phone's
          time zone and type, the app's version, your alert rules, and your
          weight, wings and star settings. Alerts are delivered through Expo's
          notification service and Apple's or Google's. Choosing "Remove this
          phone" in the app deletes all of it at once, and we delete a phone's
          data by ourselves once it has not been in touch for 180 days. Before
          the app is released, this page will name the company that hosts the
          alert service.
        </P>
      </Section>

      <Section title="Why we may handle your data">
        <P>
          {ACCOUNTS
            ? "We handle the technical detail of each request because it is needed to deliver the site and keep it safe, and we count visits to know what is used. Both are in our legitimate interest. We handle what is in your account because you asked us for one, and we could not run it otherwise. We keep reports and the record of what our team did because we have a legitimate interest in keeping members safe. We do not sell any of it, share it for advertising, or use it to build a profile of you."
            : "The only personal data we handle is the technical detail of each request described above. We handle it because it is needed to deliver the site and keep it safe, and to count visits so we know what is used. Both are in our legitimate interest. We do not sell it, share it for advertising, or use it to build a profile of you."}
        </P>
      </Section>

      <Section title="Your rights">
        <P>
          Under data protection law, you can ask us what personal data we hold
          about you, and ask us to correct it, delete it or stop using it.{" "}
          {ACCOUNTS
            ? `You can see and change most of it yourself on your ${FEATURES.community ? "profile" : "account page"}, and delete all of it there.`
            : "Since we hold almost nothing that could identify you, there is usually nothing to send, but we will always answer."}{" "}
          If you are not happy with our answer, you can complain to Ireland's{" "}
          <Link href={DPC}>Data Protection Commission</Link>.
        </P>
      </Section>

      <Section title="Children">
        {ACCOUNTS ? (
          <P>
            The forecast is for anyone interested in wing foiling. An account is
            for people aged 16 or over. If you think someone younger has one,
            tell us and we will delete it.
          </P>
        ) : (
          <P>
            The site is for anyone interested in wing foiling. It does not ask
            for anyone's age, name or contact details, and so it collects none
            from children.
          </P>
        )}
      </Section>

      <Section title="Changes to this policy">
        <P>
          If what the site does with data changes, we will change this page
          before it happens. The date at the top says when it last changed.
        </P>
      </Section>
    </>
  );
}

/** What an account keeps, who sees it, and what deleting it does. */
function Accounts() {
  return (
    <>
      <Section title="Your account">
        <P>
          An account is one sign-in for the whole site. It keeps as little as it
          can:
        </P>
        <List>
          <li>
            <Strong>How you sign in</Strong>: with a code sent to your email
            address, or with your Google account, so we never have a password of
            yours. Your email address, and your name if you choose to give it,
            are kept by Clerk, the company that runs our sign-in. If you use
            Google, it also gives Clerk the name and photo on your Google
            account. We do not copy them. Other members do not see any of this
            {FEATURES.sessions &&
              ", though one who has your email address can find you by it (see Friends, below)"}
            . The emails we send you, a sign-in code and one welcome, go out
            through Clerk or Cloudflare.
          </li>
          <li>
            <Strong>Your profile, which is public</Strong>: a nickname and a
            handle. If you do not choose a nickname, we make one up. Your
            county, a few words about you, your home spot and your gear are
            there only if you add them.
          </li>
          <li>
            <Strong>Your own star ratings</Strong>, if you set them, so they
            follow you to your other devices.
          </li>
        </List>
        <P>
          Clerk uses cookies to keep you signed in. They are needed for that,
          and are not used to follow you around the web. Clerk is in the United
          States, so what it keeps leaves the European Economic Area. It is
          certified under the EU-U.S. Data Privacy Framework, which the European
          Commission accepts as protecting personal data. Where that cannot be
          used, its terms apply the Commission's standard contractual clauses
          instead.
        </P>
        <P>
          Everything else in your account is kept by Cloudflare, which also
          hosts the site. The database and members' photos are both set to be
          stored in the European Union.
        </P>
      </Section>

      {FEATURES.community && (
        <Section title="The community">
          <P>
            Threads, replies, reactions and photos are public, under your
            nickname. Anyone can read them without an account. Photos are made
            smaller on your device before they are sent, which also removes
            where and when they were taken.
          </P>
          <P>
            We also keep which channels and threads you follow, how far you have
            read, and your notifications. Only you see those. A message you
            delete is gone from the site for everyone. We keep its words, out of
            sight, in case someone reported it, until you delete your account.
          </P>
        </Section>
      )}

      {FEATURES.comments && (
        <Section title="Comments on a spot">
          <P>
            A comment on a spot's page is public, under your nickname. You can
            delete your own at any time, and it is then gone from the site for
            everyone. We keep its words, out of sight, in case someone reported
            it, until you delete your account.
          </P>
          <P>
            Members who are signed in can find you by your nickname, to mention
            you in a comment or add you as a friend, once you have published an
            activity, commented or added an event.
          </P>
        </Section>
      )}

      {FEATURES.comments && (
        <Section title="Videos you send us">
          <P>
            We use a video you send to make the community's webcams. Only the
            site's team can see it. With it we keep when and where it was
            filmed, which way it looks, what your phone says about the camera,
            the name you give it, and the forecast for that hour. We are sent an
            email with your nickname and a link to the video.
          </P>
          <P>
            We keep it until you delete your account, or until you ask us to
            delete it.
          </P>
        </Section>
      )}

      {FEATURES.points && (
        <Section title="Points">
          <P>
            Beside your name on a comment is your level, which comes from what
            you do here: comments and the upvotes on them, ratings, activities
            and videos. Members who are signed in can see how many points you
            have on your page. Only you can see what they are for.
          </P>
          <P>
            We keep how you rate the conditions at a spot, and use it to improve
            the forecast. Nobody else is told which ratings and upvotes are
            yours. They are deleted with your account.
          </P>
        </Section>
      )}

      {FEATURES.lostFound && (
        <Section title="Lost and found">
          <P>
            A report is public, with its photo, the spot and the days, but it
            does not say who wrote it. You can choose to keep the details and
            the photo back. Then only the person you say yes to and the site's
            team can see them.
          </P>
          <P>
            To answer a report, you write a message and give an email address.
            The person who wrote the report reads the message. They get your
            address, and you get theirs, only if they say yes. A report and its
            answers are deleted after about six months.
          </P>
        </Section>
      )}

      {FEATURES.events && (
        <Section title="Events on the map">
          <P>
            An event is public, with its picture, but it does not say who put it
            up. If you press "I'm going", other people see only how many are
            going, not that you are one of them.
            {FEATURES.sessions &&
              " Your friends are the exception: somebody you have added, who has added you too, sees your nickname there."}
          </P>
          <P>
            Photos you add to an event are public too, without your name. They
            are made smaller on your device before they are sent, which also
            removes where and when they were taken. You and the event's
            organiser can remove them, and they are deleted with the event, 30
            days after its day.
          </P>
        </Section>
      )}

      {hasNotifications(FEATURES) && (
        <Section title="Notifications">
          <P>
            If you are signed in, we keep the spots you starred on your account,
            so they are the same on your phone and your computer, and so we can
            tell you about events and comments there. Nobody else sees them.
          </P>
          <P>
            We keep your notifications, and whether you have read them, for{" "}
            {KEPT_DAYS} days.
          </P>
          <P>
            If you turn notifications on for a phone or a computer, its browser
            gives us an address to send them to. They go through the service of
            whoever makes that browser, such as Google, Apple, Mozilla or
            Microsoft, encrypted so that only your device can read them. Signing
            out there makes the address stop working. We delete it when you turn
            notifications off, or the first time it no longer works.
          </P>
        </Section>
      )}

      {FEATURES.sessions && (
        <Section title="Friends">
          <P>
            Anyone who is signed in and finds you can add you as a friend, and
            you are told who has. It does not let them see an activity you have
            not published. Once you have added each other, each of you can also
            see which events the other is going to. Nobody else is shown who
            your friends are.
          </P>
          <P>
            While you have the site open and are signed in, other members who
            are signed in see that you are online, unless you turn that off in
            your Settings. For this we keep the time you were last here, for a
            few minutes.
          </P>
          <P>
            Somebody who types your whole email address can find your nickname,
            unless you turn that off in your Settings. We check the address with
            Clerk and do not keep it. Your link shows your nickname to whoever
            opens it.
          </P>
          <P>
            Who you have added is kept until you remove them or delete your
            account.
          </P>
        </Section>
      )}

      {FEATURES.sessions && (
        <Section title="Your activities">
          <P>
            When you save an activity we keep its route, its day, distance,
            duration, top speed and jibes, until you delete it or your account.
            At least 200 metres around the start and the finish are cut off on
            your own device before anything is sent, and the time of day is left
            out. The file from your watch is never sent.
          </P>
          <P>
            If you link a Garmin watch, our app on it sends us each ride you
            save, with its full route and its times. Our server keeps the same
            things as above, cuts off the start and the finish in the same way,
            and then forgets the rest. We also keep that the watch is linked,
            and since when, until you unlink it or delete your account.
          </P>
          <P>
            Only you can see an activity you save, until you say otherwise. If
            you publish it, every signed-in member can see it on your profile
            with your nickname, and it counts on the leaderboards. If you show
            it on the map, anyone can see it there for 24 hours, signed in or
            not, and a link to it shows its route and your nickname. You can
            undo either at any time, but a chat may keep what a link showed.
          </P>
          <P>
            The leaders of each month and each year are given an award, which
            shows your nickname and your figure to signed-in members. It is kept
            until you delete your account, and is hidden while you have nothing
            published. If you share an award, anyone with its link can see it.
          </P>
          <P>
            Before others can see an activity, we check that its route is on the
            water. Our server does this with map tiles from OpenFreeMap, which
            shows them the area and not who you are.
          </P>
        </Section>
      )}

      {FEATURES.market && (
        <Section title="The marketplace">
          <P>
            An ad and its photos are public, with the county and the town you
            give. Reviews are public too, under the nickname of the person who
            wrote them.
          </P>
          <P>
            To sell, you give an email address for buyers. It is the one you
            signed in with, unless you change it before you publish. It is not
            in the ad. It is shown only to a signed-in member who asks for it on
            one of your ads, and we keep a record of who asked and about which
            ad. We do not ask for a phone number. The ads you save are kept with
            your account, and only you see them.
          </P>
        </Section>
      )}

      <Section title="Reports">
        <P>
          When you report something, the site's team sees the report and who
          sent it. The person you reported is not told who it was. We keep a
          record of what the team removes and of accounts it suspends, and why.
        </P>
      </Section>

      <Section title="Deleting your account">
        <P>
          Choose "Delete account" on your profile. This deletes your sign-in
          with Clerk, your profile, your contact address, your star ratings,
          your photos, your ads, your lost and found reports and answers, your
          events and activities, your notifications and the phones they went to,
          and what you saved, starred and followed. It happens at once and
          cannot be undone.
        </P>
        <P>
          What you wrote in threads, comments and reviews stays, so that other
          people's conversations still make sense, but under the name "Former
          member". Delete any message you do not want to leave behind first. If
          something you wrote still says who you are after that, ask us and we
          will remove it. The database can be put back to how it was at any time
          in the last 30 days, so what you delete stays in its backups for up to
          30 days.
        </P>
      </Section>
    </>
  );
}
