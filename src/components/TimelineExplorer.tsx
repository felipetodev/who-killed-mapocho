import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { Button } from "@ui-sdk/react/button";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import SourceLinks from "./SourceLinks";
import TimelineDayEvents from "./TimelineDayEvents";
import type { Day } from "../lib/timeline";
import { formatDateCL, formatDayMonthCL, formatMonthCL } from "../lib/format";

const PER_ROW = 3;
type View = "event" | "day";
const ANCHOR = "#dia-";
const countEvents = (n: number) => `${n} ${n === 1 ? "hecho" : "hechos"}`;

function dateRange(from: string, to: string) {
  const result: string[] = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5)
    result.push(new Date(t).toISOString().slice(0, 10));
  return result;
}

export default function TimelineExplorer({ days }: { days: Day[] }) {
  const events = useMemo(() => days.flatMap((d) => d.events), [days]);
  const dates = useMemo(
    () => dateRange(days[0].date, days.at(-1)!.date),
    [days],
  );
  const [view, setView] = useState<View>("event");
  const [{ i, direction }, setStep] = useState(() => {
    const last = events.findLastIndex((h) => h.time);
    return { i: last < 0 ? events.length - 1 : last, direction: 0 };
  });
  const current = events[i];
  const dayIndex = days.findIndex((d) => d.date === current.date);
  const day = days[dayIndex];
  const isDayView = view === "day";
  const viewKey = isDayView ? day.date : current.id;

  const dots = useRef<(HTMLElement | null)[]>([]);
  const frame = useRef<HTMLDivElement>(null);
  const controls = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);

  const goTo = (n: number) =>
    setStep((prev) =>
      n === prev.i ? prev : { i: n, direction: Math.sign(n - prev.i) },
    );
  const goToDay = (date: string) => {
    if (date !== current.date) goTo(events.findIndex((h) => h.date === date));
  };

  useEffect(() => {
    const readHash = () => {
      const n = events.findIndex((h) => `${ANCHOR}${h.date}` === location.hash);
      if (n < 0) return;
      setView("day");
      setStep({ i: n, direction: 0 });
    };
    readHash();
    addEventListener("hashchange", readHash);
    return () => removeEventListener("hashchange", readHash);
  }, [events]);

  const anchor = isDayView ? ANCHOR + current.date : "";
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (anchor !== location.hash)
      history.replaceState(
        history.state,
        "",
        anchor || location.pathname + location.search,
      );
  }, [anchor]);

  useEffect(() => {
    const m = frame.current!;
    const x =
      dots.current[i]!.getBoundingClientRect().left -
      m.getBoundingClientRect().left;
    if (x < 24 || x > m.clientWidth - 24) m.scrollLeft += x - m.clientWidth / 2;
  }, [i]);

  useLayoutEffect(() => {
    const overflow =
      content.current!.getBoundingClientRect().top -
      (64 + controls.current!.offsetHeight);
    if (overflow < 0) scrollBy({ top: overflow, behavior: "instant" });
  }, [viewKey, view]);

  function pickNearest(e: MouseEvent) {
    if (e.detail === 0) return;
    let best = { n: i, d: Infinity };
    dots.current.forEach((p, n) => {
      if (!p) return;
      const r = p.getBoundingClientRect();
      const d = Math.hypot(
        (r.x + r.width / 2 - e.clientX) * 3,
        r.y + r.height / 2 - e.clientY,
      );
      if (d < best.d) best = { n, d };
    });
    if (isDayView) goToDay(events[best.n].date);
    else goTo(best.n);
  }

  const step = isDayView
    ? {
        prev: days[dayIndex - 1] && {
          text: formatDayMonthCL(days[dayIndex - 1].date),
          run: () => goToDay(days[dayIndex - 1].date),
        },
        next: days[dayIndex + 1] && {
          text: formatDayMonthCL(days[dayIndex + 1].date),
          run: () => goToDay(days[dayIndex + 1].date),
        },
      }
    : {
        prev: i > 0 && { text: "Anterior", run: () => goTo(i - 1) },
        next: i < events.length - 1 && {
          text: "Siguiente",
          run: () => goTo(i + 1),
        },
      };

  const rows = Math.ceil(
    Math.max(...days.map((d) => d.events.length)) / PER_ROW,
  );
  return (
    <div className="timeline">
      <div className="timeline-frame" ref={frame}>
        <Toolbar
          className="timeline-chart"
          loop={false}
          aria-label="Todos los hechos, por fecha"
          onClick={pickNearest}
          style={{ "--days": dates.length, "--rows": rows } as CSSProperties}
        >
          {dates.map((f, c) => {
            const dayEvents = days.find((d) => d.date === f)?.events ?? [];
            const isCurrentDay = f === current.date;
            return (
              <div key={f} className="timeline-day">
                <div className="timeline-dots">
                  {dayEvents.map((h) => {
                    const k = events.indexOf(h);
                    return (
                      <ToolbarButton
                        key={h.id}
                        className="timeline-dot"
                        ref={(el: HTMLElement | null) => {
                          dots.current[k] = el;
                        }}
                        disabled={isDayView}
                        focusableWhenDisabled={false}
                        aria-label={`${formatDayMonthCL(h.date)}${h.time ? `, ${h.time}` : ""}: ${h.lead}`}
                        aria-pressed={!isDayView && k === i}
                        data-read={isDayView || k < i ? "" : undefined}
                        data-in-day={isDayView && isCurrentDay ? "" : undefined}
                        onFocus={(e) => {
                          if (e.currentTarget.matches(":focus-visible"))
                            goTo(k);
                        }}
                      />
                    );
                  })}
                </div>
                <div className="timeline-number">
                  {dayEvents.length > 0 && (
                    <ToolbarButton
                      aria-label={`${formatDayMonthCL(f)}: ver ${dayEvents.length === 1 ? "el hecho" : `los ${dayEvents.length} hechos`} del día`}
                      aria-pressed={isDayView && isCurrentDay}
                      data-current={isCurrentDay ? "" : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        setView("day");
                        goToDay(f);
                      }}
                    >
                      {Number(f.slice(8))}
                    </ToolbarButton>
                  )}
                  {(c === 0 || f.endsWith("-01")) && (
                    <span aria-hidden="true">{formatMonthCL(f)}</span>
                  )}
                </div>
              </div>
            );
          })}
        </Toolbar>
      </div>

      <div className="timeline-controls" ref={controls}>
        <SegmentedControl
          className="timeline-view"
          aria-label="Qué mostrar"
          value={view}
          onValueChange={(v) => {
            if (v) setView(v as View);
          }}
        >
          <SegmentedControlIndicator />
          <SegmentedControlItem value="event">Un hecho</SegmentedControlItem>
          <SegmentedControlItem value="day">Todo el día</SegmentedControlItem>
        </SegmentedControl>
        <div className="timeline-steps">
          <Button
            className="timeline-button"
            disabled={!step.prev}
            aria-label={
              isDayView
                ? `Día anterior${step.prev ? `: ${step.prev.text}` : ""}`
                : "Hecho anterior"
            }
            onClick={() => step.prev && step.prev.run()}
          >
            ←<span>{step.prev ? step.prev.text : "Anterior"}</span>
          </Button>
          <Button
            className="timeline-button"
            disabled={!step.next}
            aria-label={
              isDayView
                ? `Día siguiente${step.next ? `: ${step.next.text}` : ""}`
                : "Hecho siguiente"
            }
            onClick={() => step.next && step.next.run()}
          >
            <span>{step.next ? step.next.text : "Siguiente"}</span>→
          </Button>
        </div>
      </div>

      <div className="timeline-event" ref={content}>
        <div className="timeline-date" role="status">
          <h2 className="headline headline-3">
            <time dateTime={current.date}>{formatDateCL(current.date)}</time>
          </h2>
          <p className="meta mt-1">
            {isDayView
              ? countEvents(day.events.length)
              : `${current.time ? `${current.time} h` : "Sin hora registrada"}. Hecho ${i + 1} de ${events.length}`}
          </p>
        </div>
        <div
          key={viewKey}
          className="timeline-text"
          aria-live={isDayView ? undefined : "polite"}
          style={{ "--direction": direction } as CSSProperties}
        >
          {isDayView ? (
            <TimelineDayEvents day={day} />
          ) : (
            <>
              <p
                className="headline timeline-lead"
                data-long={current.lead.length > 240 ? "" : undefined}
              >
                {current.lead}
              </p>
              {current.rest && <p className="timeline-rest">{current.rest}</p>}
              <p className="meta timeline-sources mt-5">
                <SourceLinks urls={current.sources} />
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
