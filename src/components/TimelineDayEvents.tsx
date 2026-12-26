import { useState } from "react";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import {
  Timeline,
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle,
} from "@ui-sdk/react/timeline";
import { Toggle } from "@ui-sdk/react/toggle";
import SourceLinks from "./SourceLinks";
import type { Day, DayEvent } from "../lib/timeline";
import { formatDayMonthCL } from "../lib/format";

export default function TimelineDayEvents({ day }: { day: Day }) {
  const longIds = day.events.filter((h) => h.rest).map((h) => h.id);
  const [openIds, setOpenIds] = useState<ReadonlySet<string>>(
    () => new Set(day.events.length === 1 ? longIds : []),
  );
  const allOpen = openIds.size === longIds.length;
  const withTime = day.events.filter((h) => h.time);
  const withoutTime = day.events.filter((h) => !h.time);

  function setOpen(id: string, isOpen: boolean) {
    const updated = new Set(openIds);
    if (isOpen) updated.add(id);
    else updated.delete(id);
    setOpenIds(updated);
  }

  const renderList = (events: DayEvent[], label: string) => (
    <Timeline
      loop={false}
      className="timeline-list"
      data-flat={withTime.length ? undefined : ""}
      aria-label={label}
    >
      {events.map((h) => (
        <TimelineItem key={h.id} className="timeline-item">
          {h.time && (
            <TimelineTime
              className="timeline-time"
              dateTime={`${h.date}T${h.time}`}
            >
              {h.time}
            </TimelineTime>
          )}
          <TimelineMarker className="timeline-marker" />
          <TimelineConnector className="timeline-connector" />
          <Collapsible
            className="timeline-body"
            open={openIds.has(h.id)}
            onOpenChange={(isOpen) => setOpen(h.id, isOpen)}
          >
            <TimelineTitle className="timeline-sentence">
              {h.lead}
            </TimelineTitle>
            {h.rest && (
              <CollapsiblePanel className="timeline-panel">
                <TimelineDescription className="timeline-day-rest">
                  {h.rest}
                </TimelineDescription>
              </CollapsiblePanel>
            )}
            <div className="meta timeline-day-footer">
              {h.rest && (
                <CollapsibleTrigger className="timeline-more">
                  {openIds.has(h.id)
                    ? "Mostrar menos"
                    : h.moreSentences === 1
                      ? "Leer 1 frase más"
                      : `Leer ${h.moreSentences} frases más`}
                  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="m3.5 6 4.5 4.5L12.5 6"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </CollapsibleTrigger>
              )}
              <SourceLinks urls={h.sources} />
            </div>
          </Collapsible>
        </TimelineItem>
      ))}
    </Timeline>
  );

  return (
    <div>
      {longIds.length > 1 && (
        <Toggle
          className="timeline-button timeline-toggle-all"
          pressed={allOpen}
          onPressedChange={(isOpen) =>
            setOpenIds(new Set(isOpen ? longIds : []))
          }
        >
          {allOpen
            ? "Mostrar solo la primera frase"
            : "Mostrar los textos completos"}
        </Toggle>
      )}
      {withTime.length > 0 &&
        renderList(withTime, `Hechos del ${formatDayMonthCL(day.date)}`)}
      {withTime.length > 0 && withoutTime.length > 0 && (
        <h3 className="meta timeline-untimed">Sin hora registrada</h3>
      )}
      {withoutTime.length > 0 &&
        renderList(
          withoutTime,
          `Hechos sin hora del ${formatDayMonthCL(day.date)}`,
        )}
    </div>
  );
}
