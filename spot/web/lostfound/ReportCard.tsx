/** One report as a card: what it is, where and when, and what can be done about it. */
import { Flag, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { reportTitle, type Report } from "../../../lostfound/shared/types";
import { lostFoundHref } from "../../../force5/src/siteNav";
import { ShareButton } from "../../../shared/web/ShareDialog";
import { lostFoundPicture } from "../../../share/shared/links";
import { Button, Card, Heading, Tag } from "../../../ui";
import { tv } from "../../../ui/tv";
import { reportDays } from "./days";

const styles = tv({
  slots: {
    base: "grid content-start gap-3",
    top: "flex items-start gap-3",
    photo: "size-20 shrink-0 rounded-control object-cover",
    words: "grid min-w-0 flex-1 gap-1",
    link: "text-ink no-underline hover:text-chart-magenta",
    where: "m-0 text-body leading-normal text-ink-2",
    details:
      "m-0 text-prose leading-normal wrap-anywhere whitespace-pre-wrap text-ink-2",
    quiet: "m-0 text-body leading-normal text-ink-muted",
    acts: "flex flex-wrap items-center gap-2",
  },
});

export type Act = "answer" | "flag" | "takeDown" | "keep";

export function ReportCard({
  report,
  today,
  onAct,
  inside = false,
  children,
}: {
  report: Report;
  /** YYYY-MM-DD, in Ireland. */
  today: string;
  onAct: (act: Act, report: Report) => void;
  /** In another report's card, as something it may match: no box of its own. */
  inside?: boolean;
  /** What belongs under it: the answers to it, and what it may match. */
  children?: ReactNode;
}) {
  const s = styles();
  const title = reportTitle(report);
  const { mine, answered, flags } = report;
  // Only the site's team is told how many flags there are.
  const team = flags !== undefined;
  return (
    <Card
      pad={inside ? "none" : "md"}
      className={s.base()}
      data-report={report.id}
    >
      <div className={s.top()}>
        {report.photoUrl && (
          <img className={s.photo()} src={report.photoUrl} alt="" />
        )}
        <div className={s.words()}>
          <Heading
            level="card"
            aside={mine ? <Tag>Yours</Tag> : answered && <Tag>Answered</Tag>}
          >
            <a className={s.link()} href={lostFoundHref(report.id)}>
              {title}
            </a>
          </Heading>
          <p className={s.where()}>
            {report.spotName}, {reportDays(report, today)}
          </p>
        </div>
      </div>
      {report.details !== null && (
        <p className={s.details()}>{report.details}</p>
      )}
      {report.hidden && (
        <p className={s.quiet()}>
          {mine
            ? "Only you can see the details"
            : report.details === null
              ? "Some details are kept back"
              : "These details are kept back from everyone else"}
        </p>
      )}
      <div className={s.acts()}>
        {!mine && !answered && (
          <Button size="sm" onClick={() => onAct("answer", report)}>
            {report.kind === "found" ? "It’s mine" : "I found it"}
          </Button>
        )}
        <ShareButton
          what={title}
          heading="Share this"
          size="sm"
          variant="quiet"
          things={[
            {
              title: `${title} at ${report.spotName}`,
              href: lostFoundHref(report.id),
              // As anyone sees it, whoever is sharing: nothing kept back is in it.
              picture:
                (!report.hidden && report.photoUrl) ||
                lostFoundPicture(report.id),
            },
          ]}
        />
        {(mine || team) && (
          <Button
            variant="quiet"
            size="sm"
            onClick={() => onAct("takeDown", report)}
          >
            <Trash2 size={15} strokeWidth={1.75} aria-hidden="true" />
            Take down
          </Button>
        )}
        {team && flags > 0 && (
          <Button size="sm" onClick={() => onAct("keep", report)}>
            Reported {flags === 1 ? "once" : `${flags} times`}, keep it
          </Button>
        )}
        {!mine && !team && (
          <Button
            variant="quiet"
            size="sm"
            icon
            aria-label={`Report a problem with “${title}”`}
            title="Report a problem"
            onClick={() => onAct("flag", report)}
          >
            <Flag size={15} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        )}
      </div>
      {children}
    </Card>
  );
}
