import { useEffect, useRef, useState } from "react";
import { Button } from "@ui-sdk/react/button";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { SECTIONS, type Section } from "../lib/feed";
import { dayName, type Note } from "../lib/press";
import PressLinks from "./PressLinks";
import PressWidget from "./PressWidget";

const BATCH_SIZE = 9;
const MIN_WIDTH = 320;
const SECTION_KEYS = Object.keys(SECTIONS) as Section[];
type Filter = Section | "all";

function useColumnCount() {
  const frame = useRef<HTMLDivElement>(null);
  const [columnCount, setColumnCount] = useState<number>();
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const fitting = Math.floor(entry.contentRect.width / MIN_WIDTH);
      setColumnCount(Math.min(3, Math.max(1, fitting)));
    });
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  return { frame, columnCount };
}

function SocialPost({ note }: { note: Note }) {
  return (
    <article id={note.id}>
      <p className="meta social-origin">
        <strong>{SECTIONS[note.section].label}</strong>
        {" · "}
        {dayName(note.day)}
        {note.time && `, ${note.time}`}
      </p>
      <PressWidget
        note={note}
        fallback={
          <div className="card social-fallback">
            <h2>{note.source}</h2>
            <p>{note.title}</p>
            {note.text && <p>{note.text}</p>}
            <PressLinks note={note} />
          </div>
        }
      />
    </article>
  );
}

export default function PressSocial({ notes }: { notes: Note[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [target, setTarget] = useState<string>();
  const { frame, columnCount } = useColumnCount();

  useEffect(() => {
    const readHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const n = notes.findIndex((note) => note.id === id);
      if (n < 0) return;
      setFilter("all");
      setVisibleCount(Math.ceil((n + 1) / BATCH_SIZE) * BATCH_SIZE);
      setTarget(id);
    };
    readHash();
    addEventListener("hashchange", readHash);
    return () => removeEventListener("hashchange", readHash);
  }, [notes]);
  useEffect(() => {
    if (target && columnCount)
      document.getElementById(target)?.scrollIntoView({ behavior: "instant" });
  }, [target, columnCount]);

  const filtered =
    filter === "all" ? notes : notes.filter((n) => n.section === filter);
  const visible = filtered.slice(0, visibleCount);
  const remaining = filtered.length - visible.length;
  const options: { value: Filter; text: string; n: number }[] = [
    { value: "all", text: "Todas", n: notes.length },
    ...SECTION_KEYS.map((section) => ({
      value: section,
      text: SECTIONS[section].label,
      n: notes.filter((note) => note.section === section).length,
    })),
  ];
  return (
    <div className="social">
      <div className="social-bar">
        <SegmentedControl
          className="social-filter"
          aria-label="Origen de las publicaciones"
          value={filter}
          onValueChange={(v) => {
            if (!v) return;
            setFilter(v as Filter);
            setVisibleCount(BATCH_SIZE);
          }}
        >
          <SegmentedControlIndicator />
          {options.map(({ value, text, n }) => (
            <SegmentedControlItem key={value} value={value}>
              {text} <span className="social-count">{n}</span>
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        {(filter === "all" || filter === "calle") && (
          <p className="meta">
            La Calle es lo que publican las personas. Este sitio no verifica su
            contenido.
          </p>
        )}
      </div>
      <div
        className="social-wall"
        data-measured={columnCount ? "" : undefined}
        ref={frame}
      >
        {Array.from({ length: columnCount ?? 3 }, (_, c) => (
          <div key={c} className="social-column">
            {visible
              .filter((_, i) => i % (columnCount ?? 3) === c)
              .map((note) => (
                <SocialPost key={note.id} note={note} />
              ))}
          </div>
        ))}
      </div>
      {remaining > 0 && (
        <Button
          className="press-button social-more"
          onClick={() => setVisibleCount(visibleCount + BATCH_SIZE)}
        >
          Ver {Math.min(BATCH_SIZE, remaining)} más
          <span className="meta">
            {visible.length} de {filtered.length}
          </span>
        </Button>
      )}
    </div>
  );
}
