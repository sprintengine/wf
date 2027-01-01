/** Events, a part of a rider's account: those they are going to, and those they added. */
import { Suspense, lazy, useCallback, useMemo, useState } from "react";
import { AHEAD_DAYS, type MapEvent } from "../../../events/shared/types";
import { eventDay, goingWords } from "../../../events/shared/words";
import { eventHref } from "../../../force5/src/siteNav";
import { eventsApi } from "../../../shared/web/eventsApi";
import { openPage } from "../../../shared/web/openPage";
import { useExactTitle } from "../../../shared/web/usePageTitle";
import { YOUR_EVENTS_TITLE } from "../../../site/shared/pageTitle";
import {
  Button,
  Empty,
  Heading,
  PartHead,
  Row,
  Rows,
  Skeleton,
} from "../../../ui";
import { tv } from "../../../ui/tv";
import { useLoaded, type Reader } from "../riders/useSessions";
import { dublinDate } from "../spot";

const AddEvent = lazy(() => import("../../../shared/web/AddEvent"));

const styles = tv({
  slots: {
    base: "grid max-w-form content-start gap-7",
    part: "grid gap-3",
  },
});

const DAY = 86_400_000;

export default function YourEvents({ reader }: { reader: Reader }) {
  useExactTitle(YOUR_EVENTS_TITLE);
  const s = styles();
  const { getToken, signedIn } = reader;
  const api = useMemo(() => eventsApi(getToken), [getToken]);
  const today = dublinDate(Date.now());
  const read = useCallback(
    () => api.list(today, dublinDate(Date.now() + AHEAD_DAYS * DAY)),
    [api, today],
  );
  const { loaded, again } = useLoaded(signedIn ? read : null);
  const [adding, setAdding] = useState(false);

  if (loaded.state === "failed")
    return (
      <Empty
        as="h1"
        title="Your events could not be loaded"
        alert
        actions={<Button onClick={again}>Try again</Button>}
      >
        {loaded.message}
      </Empty>
    );
  if (loaded.state === "loading")
    return (
      <div aria-busy="true" aria-label="Loading">
        <Skeleton className="h-40 w-full" />
      </div>
    );
  const going = loaded.value.filter((event) => event.iAmGoing);
  const added = loaded.value.filter((event) => event.mine && !event.iAmGoing);
  const add = (
    <Button variant="primary" onClick={() => setAdding(true)}>
      Add an event
    </Button>
  );
  const list = (name: string, events: readonly MapEvent[]) =>
    events.length > 0 && (
      <section className={s.part()} aria-label={name}>
        <Heading>{name}</Heading>
        <Rows>
          {events.map((event) => (
            <Row
              key={event.id}
              inList
              href={eventHref(event.id)}
              title={event.title}
              detail={`${event.spotName}, ${eventDay(event.day, today)}, ${event.from}`}
              end={event.going > 0 && goingWords(event)}
              chevron
            />
          ))}
        </Rows>
      </section>
    );
  return (
    <>
      {going.length || added.length ? (
        <>
          <PartHead title="Events" actions={add} />
          <div className={s.base()}>
            {list("Going to", going)}
            {list("Added by you", added)}
          </div>
        </>
      ) : (
        <Empty as="h1" title="No events coming up" actions={add}>
          The ones you add or say you are going to are here.
        </Empty>
      )}
      {adding && (
        <Suspense fallback={null}>
          <AddEvent
            open
            day={today}
            from="12:00"
            spotId={null}
            api={api}
            onAdded={(event) => openPage(eventHref(event.id))}
            onClose={() => setAdding(false)}
          />
        </Suspense>
      )}
    </>
  );
}
