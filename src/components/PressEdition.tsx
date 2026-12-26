import { useEffect, useRef, useState } from "react";
import { Button } from "@ui-sdk/react/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@ui-sdk/react/tabs";
import PressLinks from "./PressLinks";
import {
  countNotes,
  dayName,
  groupByDay,
  type DayGroup,
  type Note,
} from "../lib/press";

const VISIBLE_COUNT = 6;
const DAYPARTS = [
  { name: "Noche", phrase: "la noche", from: "18:00" },
  { name: "Tarde", phrase: "la tarde", from: "12:00" },
  { name: "Mañana", phrase: "la mañana", from: "00:00" },
];

function groupByDaypart(notes: Note[]) {
  const remaining = [...notes];
  const groups = DAYPARTS.map(({ name, phrase, from }) => {
    const matching = remaining.filter((note) => note.time && note.time >= from);
    matching.forEach((note) => remaining.splice(remaining.indexOf(note), 1));
    return { name, phrase, notes: matching };
  });
  return [
    ...groups,
    { name: "Sin hora registrada", phrase: "ese día", notes: remaining },
  ].filter((daypart) => daypart.notes.length > 0);
}

function NoteMeta({ note }: { note: Note }) {
  return (
    <p className="meta">
      <strong>{note.outlet}</strong>
      {note.time && <> · {note.time}</>}
    </p>
  );
}

function Highlights({ note }: { note: Note }) {
  if (note.highlights.length === 0) return null;
  return (
    <ul className="edition-highlights">
      {note.highlights.map((highlight) => (
        <li key={highlight}>{highlight}</li>
      ))}
    </ul>
  );
}

function DaypartColumn({
  name,
  phrase,
  notes,
  target,
}: {
  name: string;
  phrase: string;
  notes: Note[];
  target?: string;
}) {
  const [showAll, setShowAll] = useState(
    () => notes.findIndex((note) => note.id === target) >= VISIBLE_COUNT,
  );
  const hiddenCount = notes.length - VISIBLE_COUNT;
  const visible =
    showAll || hiddenCount <= 1 ? notes : notes.slice(0, VISIBLE_COUNT);
  return (
    <section className="edition-column">
      <h3>
        {name} <span className="count">{notes.length}</span>
      </h3>
      <ul>
        {visible.map((note) => (
          <li key={note.id} id={note.id}>
            <Collapsible defaultOpen={note.id === target}>
              <h4>
                <CollapsibleTrigger className="edition-headline">
                  <span className="headline">{note.title}</span>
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
              </h4>
              <NoteMeta note={note} />
              <CollapsiblePanel className="edition-collapsible">
                <div className="edition-detail">
                  {note.summary && <p>{note.summary}</p>}
                  <Highlights note={note} />
                  <PressLinks note={note} />
                </div>
              </CollapsiblePanel>
            </Collapsible>
          </li>
        ))}
      </ul>
      {hiddenCount > 1 && (
        <Button className="press-button" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Mostrar menos" : `Ver ${hiddenCount} más de ${phrase}`}
        </Button>
      )}
    </section>
  );
}

function DayEdition({ group, target }: { group: DayGroup; target?: string }) {
  const withSummary = group.notes.filter((note) => note.summary);
  const [lead = group.notes[0], ...others] = withSummary;
  const secondary = others.slice(0, 2);
  const remaining = group.notes.filter(
    (note) => note !== lead && !secondary.includes(note),
  );
  return (
    <>
      <div
        className="edition-front"
        data-single={secondary.length ? undefined : ""}
      >
        <article className="edition-lead" id={lead.id}>
          <NoteMeta note={lead} />
          <h3 className="headline headline-2">{lead.title}</h3>
          {lead.summary && <p className="edition-summary">{lead.summary}</p>}
          <Highlights note={lead} />
          <PressLinks note={lead} />
        </article>
        {secondary.length > 0 && (
          <div className="edition-secondary">
            {secondary.map((note) => (
              <article key={note.id} id={note.id}>
                <NoteMeta note={note} />
                <h3 className="headline headline-3">{note.title}</h3>
                <p>{note.summary}</p>
                <Highlights note={note} />
                <PressLinks note={note} />
              </article>
            ))}
          </div>
        )}
      </div>
      {remaining.length > 0 && (
        <div className="edition-columns">
          {groupByDaypart(remaining).map((daypart) => {
            const ownTarget = daypart.notes.find(
              (note) => note.id === target,
            )?.id;
            return (
              <DaypartColumn
                key={`${daypart.name} ${ownTarget ?? ""}`}
                target={ownTarget}
                {...daypart}
              />
            );
          })}
        </div>
      )}
    </>
  );
}

export default function PressEdition({ notes }: { notes: Note[] }) {
  const days = groupByDay(notes);
  const [day, setDay] = useState(days[0].day);
  const [target, setTarget] = useState<string>();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const readHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const note = notes.find((item) => item.id === id);
      if (!note) return;
      setDay(note.day);
      setTarget(id);
    };
    readHash();
    addEventListener("hashchange", readHash);
    return () => removeEventListener("hashchange", readHash);
  }, [notes]);
  useEffect(() => {
    if (target)
      document.getElementById(target)?.scrollIntoView({ behavior: "instant" });
  }, [target]);

  return (
    <Tabs
      className="edition"
      value={day}
      onValueChange={(v) => v && setDay(v)}
      ref={root}
    >
      <TabsList aria-label="Días" className="edition-days">
        {days.map((group) => (
          <TabsTab key={group.day} value={group.day} className="edition-day">
            <span>{dayName(group.day)}</span>
            <span className="meta">{countNotes(group.notes.length)}</span>
          </TabsTab>
        ))}
        <TabsIndicator className="edition-indicator" />
      </TabsList>
      {days.map((group, i) => {
        const previous = days[i + 1];
        return (
          <TabsPanel
            key={group.day}
            value={group.day}
            className="edition-panel"
          >
            <h2 className="sr-only">{dayName(group.day)}</h2>
            <DayEdition group={group} target={target} />
            {previous && (
              <Button
                className="press-button edition-previous"
                onClick={() => {
                  setDay(previous.day);
                  root.current?.scrollIntoView({ behavior: "instant" });
                }}
              >
                Seguir: {dayName(previous.day)}
                <span className="meta">
                  {countNotes(previous.notes.length)}
                </span>
              </Button>
            )}
          </TabsPanel>
        );
      })}
    </Tabs>
  );
}
