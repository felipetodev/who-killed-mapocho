import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  createPopoverController,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
} from "@ui-sdk/react/popover";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import {
  CANAL_KEYS,
  canalLevel,
  canalLimit,
  CLOSED,
  describeCanalValue,
  highestValue,
  readCanalValue,
  REOPENED,
  type CalendarCanal,
  type CalendarSample,
  type CanalKey,
} from "../lib/canal-values";
import { param, shortDate, shortMonth } from "../lib/lab-chart";
import { addDays } from "../lib/map";

interface Day {
  canal: string;
  date: string;
  samples: CalendarSample[];
}

const LEGEND = [
  ["within", "Dentro del límite"],
  ["1", "Hasta 2 veces"],
  ["2", "2 a 5"],
  ["3", "5 a 20"],
  ["4", "Más de 20 veces el límite"],
  ["none", "Muestra sin este dato"],
];
const PH_LEGEND = [
  ["within", "Dentro del rango"],
  ["2", "Fuera del rango"],
  ["none", "Muestra sin este dato"],
];

function listDays(from: string, to: string) {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}

function groupByDay(samples: CalendarSample[]) {
  const days = new Map<string, CalendarSample[]>();
  for (const sample of samples.toReversed()) {
    const sameDay = days.get(sample.date);
    if (sameDay) sameDay.push(sample);
    else days.set(sample.date, [sample]);
  }
  return days;
}

export default function CanalCalendar({
  canals,
  from,
  to,
}: {
  canals: CalendarCanal[];
  from: string;
  to: string;
}) {
  const [paramKey, setParamKey] = useState<CanalKey>("manganese_mg_l");
  const [popover] = useState(() => createPopoverController<Day>());
  const scroller = useRef<HTMLDivElement>(null);
  const days = listDays(from, to);
  const column = (date: string) => days.indexOf(date) + 1;
  const closedColumns = {
    gridColumn: `${column(CLOSED)} / ${column(REOPENED)}`,
  };

  useEffect(() => {
    if (scroller.current)
      scroller.current.scrollLeft = scroller.current.scrollWidth;
  }, []);

  return (
    <div className="canal-calendar">
      <div className="lab-options canal-options mt-8">
        <SegmentedControl
          aria-label="Parámetro"
          value={paramKey}
          onValueChange={(key) => {
            if (key) setParamKey(key as CanalKey);
          }}
        >
          <SegmentedControlIndicator />
          {CANAL_KEYS.map((key) => (
            <SegmentedControlItem key={key} value={key}>
              {param(key).label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
      <p className="meta mt-4">
        {param(paramKey).label}, {paramKey === "ph" ? "rango" : "límite"} para
        riego: {canalLimit(paramKey)}.{" "}
        <span className="canal-hint">Toca un día para ver sus muestras.</span>
      </p>
      <ul className="canal-legend meta mt-2">
        {(paramKey === "ph" ? PH_LEGEND : LEGEND).map(([level, label]) => (
          <li key={level}>
            <i className="canal-day" data-level={level} />
            {label}
          </li>
        ))}
      </ul>

      <div className="canal-scroll" ref={scroller}>
        <div
          className="canal-grid"
          style={{ "--days": days.length } as CSSProperties}
        >
          <div className="canal-row canal-head" aria-hidden="true">
            <span className="canal-name">Canal o bocatoma</span>
            <div className="canal-days">
              <b style={closedColumns}>Bocatomas del Mapocho cerradas</b>
              {days.map((day, index) => (
                <span key={day} style={{ gridColumn: index + 1 }}>
                  {Number(day.slice(8))}
                  {(index === 0 || day.endsWith("-01")) && (
                    <em>{shortMonth(day)}</em>
                  )}
                </span>
              ))}
            </div>
            <span className="canal-last">Último dato</span>
          </div>
          {canals.map(({ name, samples }) => {
            const byDay = groupByDay(samples);
            const newest = samples.find((sample) =>
              readCanalValue(sample, paramKey),
            )?.date;
            const last = newest && highestValue(byDay.get(newest)!, paramKey);
            return (
              <div className="canal-row" key={name}>
                <span className="canal-name">{name}</span>
                <Toolbar
                  className="canal-days"
                  aria-label={`${name}: ${param(paramKey).phrase} por día`}
                >
                  <div className="canal-closed" style={closedColumns} />
                  {[...byDay].map(([date, sameDay]) => {
                    const value = highestValue(sameDay, paramKey);
                    return (
                      <ToolbarButton
                        key={date}
                        className="canal-day"
                        data-level={canalLevel(paramKey, value)}
                        style={{ gridColumn: column(date) }}
                        aria-haspopup="dialog"
                        aria-label={`${shortDate(date)}: ${value ? describeCanalValue(paramKey, value) : "sin este dato"}`}
                        onClick={(event) =>
                          void popover.open({
                            payload: { canal: name, date, samples: sameDay },
                            anchor: event.currentTarget,
                          })
                        }
                      />
                    );
                  })}
                </Toolbar>
                <span
                  className="canal-last"
                  data-exceeds={last && last.exceeds ? "" : undefined}
                >
                  {last ? (
                    <>
                      <span>
                        {last.text}
                        {last.mark && <sup>{last.mark}</sup>}
                      </span>
                      <small>{shortDate(newest)}</small>
                    </>
                  ) : (
                    "—"
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <p className="meta mt-3">
        Si hay varias muestras en un día, el color es el de la más alta; en el
        pH, el de la más alejada de 7.
      </p>

      <Popover controller={popover}>
        <PopoverContent<Day> className="canal-pop" sideOffset={6}>
          {({ payload: day }) =>
            day ? (
              <>
                <div className="canal-pop-head">
                  <div>
                    <PopoverTitle className="headline headline-3">
                      {day.canal}
                    </PopoverTitle>
                    <p className="meta">
                      {shortDate(day.date)},{" "}
                      {day.samples.length === 1
                        ? "1 muestra"
                        : `${day.samples.length} muestras`}
                    </p>
                  </div>
                  <PopoverClose aria-label="Cerrar">×</PopoverClose>
                </div>
                <div className="canal-pop-body">
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">Parámetro</th>
                        <th scope="col">Límite</th>
                        {day.samples.map((sample) => (
                          <th scope="col" key={sample.id}>
                            {sample.point}
                            <small>{sample.origin}</small>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {CANAL_KEYS.map((key) => (
                        <tr
                          key={key}
                          data-current={key === paramKey ? "" : undefined}
                        >
                          <th scope="row">{param(key).label}</th>
                          <td>{canalLimit(key)}</td>
                          {day.samples.map((sample) => {
                            const value = readCanalValue(sample, key);
                            return (
                              <td
                                key={sample.id}
                                data-exceeds={value?.exceeds ? "" : undefined}
                              >
                                {value?.text ?? "—"}
                                {value?.mark && <sup>{value.mark}</sup>}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : null
          }
        </PopoverContent>
      </Popover>
    </div>
  );
}
