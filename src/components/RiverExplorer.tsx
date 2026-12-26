import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@ui-sdk/react/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger,
} from "@ui-sdk/react/combobox";
import {
  createTooltipController,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@ui-sdk/react/tooltip";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/react/slider";
import type { Course, Route, Station } from "../lib/river";

const plain = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const courseInSentence = (name: string) =>
  name.replace(/^Estero \/ /, "").replace(/^R/, "r");

function Disclosure({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <Collapsible className="disclosure">
      <CollapsibleTrigger className="disclosure-trigger">
        <span>{title}</span>
        <svg
          className="disclosure-chevron"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="m3.5 6 4.5 4.5L12.5 6"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </CollapsibleTrigger>
      <CollapsiblePanel className="disclosure-panel">
        {children}
      </CollapsiblePanel>
    </Collapsible>
  );
}

function StationList({ stations }: { stations: Station[] }) {
  if (stations.length === 0)
    return (
      <p className="leading-snug">
        Ninguna estación de los datos corresponde a esta selección.
      </p>
    );
  return (
    <ul className="divide-y divide-rule">
      {stations.map((station) => (
        <li key={station.id} className="py-3">
          <p className="leading-snug">{station.name}</p>
          <p className="meta">
            {station.commune}. {station.types}. En registro: {station.status}
          </p>
        </li>
      ))}
    </ul>
  );
}

function LatestSample({ sample }: { sample: Course["sample"] }) {
  if (!sample)
    return (
      <p className="leading-snug">
        Ninguna muestra de los datos nombra este cauce.
      </p>
    );
  return (
    <>
      <p className="leading-snug">{sample.station}</p>
      <p className="meta">{sample.when}</p>
      <dl className="mt-3 grid grid-cols-2 gap-x-6 sm:grid-cols-3">
        {sample.values.map(({ label, value }) => (
          <div key={label} className="border-t border-rule py-2">
            <dt className="meta">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 flex flex-wrap gap-x-5">
        <a
          className="inline-flex min-h-11 items-center link"
          href={sample.pdf}
          rel="noreferrer"
        >
          Informe {sample.report} (PDF)
        </a>
        <a
          className="inline-flex min-h-11 items-center link"
          href="/laboratorio"
        >
          Ver todas las muestras
        </a>
      </p>
    </>
  );
}

const DURATION = 300;
const RANGE_STEPS = 1000;
const easeOut = (k: number) => 1 - (1 - k) ** 3;

export default function RiverExplorer({ route }: { route: Route }) {
  const { steps } = route;
  const points = useMemo(
    () => route.points.split(" ").map((point) => point.split(",").map(Number)),
    [route.points],
  );
  const [t, setT] = useState(0);
  const [index, setIndex] = useState(0);
  const [stationTooltip] = useState(() => createTooltipController<string>());
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function goTo(i: number) {
    if (i < 0 || i >= steps.length) return;
    cancelAnimationFrame(frame.current);
    setIndex(i);
    const a = t,
      b = steps[i].t;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || a === b)
      return setT(b);
    const startTime = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - startTime) / DURATION);
      setT(a + (b - a) * easeOut(k));
      if (k < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }

  function slideTo(value: number, reason: string) {
    if (reason === "step-key" || reason === "accessibility-adjust") {
      if (value <= 0) return goTo(0);
      if (value >= RANGE_STEPS) return goTo(steps.length - 1);
      return goTo(index + (value > t * RANGE_STEPS ? 1 : -1));
    }
    cancelAnimationFrame(frame.current);
    setT(value / RANGE_STEPS);
    setIndex(
      Math.max(
        0,
        steps.findLastIndex((step) => step.t <= value / RANGE_STEPS + 0.002),
      ),
    );
  }

  const fullPath = useMemo(
    () => points.map(([x, y]) => `${x},${y}`).join(" "),
    [points],
  );
  const front = useMemo(() => {
    const i = Math.max(
      1,
      points.findIndex((p) => p[2] >= t),
    );
    const [a, b] = [points[i - 1], points[i]];
    const k = (t - a[2]) / (b[2] - a[2] || 1);
    return { i, x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k };
  }, [points, t]);
  const progress = `${points
    .slice(0, front.i)
    .map(([x, y]) => `${x},${y}`)
    .join(" ")} ${front.x.toFixed(2)},${front.y.toFixed(2)}`;

  const step = steps[index];
  const moving = Math.abs(t - step.t) > 0.002;
  const atOrigin = index === 0 && t === 0;
  const marker = front;
  const reach = route.reaches.find((item) => item.id === step.course);
  const commune =
    step.kind === "commune"
      ? route.communes.find((c) => c.name === step.id)
      : undefined;
  const currentReach = reach ?? route.reaches[0];
  const stationIds = commune
    ? commune.stations
    : step.kind === "course"
      ? currentReach.stations
      : [];
  const stations = route.stations.filter((station) =>
    stationIds.includes(station.id),
  );
  const stationsScope = commune ? "en la comuna" : "en este cauce";

  return (
    <div className="river">
      <div className="river-view">
        <div
          className="river-map"
          style={{ aspectRatio: route.ratio }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            {route.context.map((line) => (
              <polyline
                key={line.slice(0, 24)}
                className="river-context"
                points={line}
              />
            ))}
            <polyline className="river-course" points={fullPath} />
            {!atOrigin && (
              <polyline className="river-progress" points={progress} />
            )}
            {!atOrigin && <polyline className="river-flow" points={progress} />}
          </svg>
          <span
            className="river-landmark"
            style={{ right: "2.5%", top: "58%" }}
          >
            Cordillera
            <br />
            de los Andes
          </span>
          <span className="river-landmark" style={{ left: "2%", top: "12%" }}>
            Océano
            <br />
            Pacífico
          </span>
          <span
            className="river-landmark river-landmark-city"
            style={{
              left: `${route.santiago.x}%`,
              top: `${route.santiago.y + 7}%`,
            }}
          >
            Santiago
          </span>
          {route.stations.map((station) => (
            <TooltipTrigger
              key={station.id}
              controller={stationTooltip}
              payload={station.name}
              aria-label={`Estación DGA: ${station.name}`}
              tabIndex={-1}
              className="river-station"
              data-active={
                String(station.course) === currentReach.id ? "" : undefined
              }
              style={{ left: `${station.x}%`, top: `${station.y}%` }}
            />
          ))}
          {route.communes.map((c) => (
            // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- mouse shortcut; the slider covers keyboard use
            <i
              key={c.name}
              className="river-stop"
              data-passed={c.t <= t + 0.002 ? "" : undefined}
              style={{ left: `${c.x}%`, top: `${c.y}%` }}
              onClick={() =>
                goTo(steps.findIndex((item) => item.id === c.name))
              }
            />
          ))}
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- mouse shortcut; the slider covers keyboard use */}
          <i
            className="river-origin"
            data-current={atOrigin ? "" : undefined}
            style={{ left: `${route.origin.x}%`, top: `${route.origin.y}%` }}
            onClick={() => goTo(0)}
          />
          <span
            className="river-origin-name"
            style={{ left: `${route.origin.x}%`, top: `${route.origin.y}%` }}
          >
            {route.origin.shortName}
          </span>
          {!atOrigin && (
            <i
              className="river-marker"
              style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
            />
          )}
          {index > 0 && !moving && (
            <span
              className="river-label"
              data-side={marker.x > 55 ? "left" : "right"}
              style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
            >
              {step.name}
            </span>
          )}
        </div>

        <Tooltip controller={stationTooltip} toggleable delay={150}>
          <TooltipContent<string> className="river-tip" sideOffset={8}>
            {(state) => (state.payload ? `Estación DGA: ${state.payload}` : "")}
          </TooltipContent>
        </Tooltip>
        <div className="river-slider">
          <span className="meta">Mar</span>
          <div className="river-track" dir="rtl">
            <Slider
              value={Math.round(t * RANGE_STEPS)}
              min={0}
              max={RANGE_STEPS}
              step={1}
              format={() => step.name}
              onValueChange={(value, details) =>
                slideTo(value as number, details.reason)
              }
            >
              <SliderControl>
                <SliderTrack>
                  <span className="river-ticks" aria-hidden="true">
                    {steps.map((item) => (
                      <i
                        key={item.id}
                        data-kind={item.kind}
                        data-passed={item.t <= t + 0.002 ? "" : undefined}
                        style={{ right: `${item.t * 100}%` }}
                      />
                    ))}
                  </span>
                  <SliderIndicator />
                  <SliderThumb aria-label="Posición del agua entre la mina y el mar" />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </div>
          <span className="meta">Mina</span>
        </div>
        <ul className="river-legend meta" aria-hidden="true">
          <li>
            <i className="river-stop river-key" />
            Comunas
          </li>
          <li>
            <i className="river-station river-key" data-active="" />
            <span>
              Estaciones DGA{" "}
              <span className="river-long">
                del {courseInSentence(currentReach.name)}
              </span>
              <span className="river-short">del cauce</span>
            </span>
          </li>
          <li>
            <i className="river-station river-key" />
            <span>
              Otras<span className="river-long"> estaciones DGA</span>
            </span>
          </li>
        </ul>
      </div>

      <div className="river-footer">
        <div className="river-card" role="status">
          <p className="meta">
            Parada {index + 1} de {steps.length}
            {step.kind === "origin" && " · Donde empieza"}
            {step.kind === "course" && " · Cauce"}
            {step.kind === "commune" && reach && ` · Comuna, ${reach.name}`}
          </p>
          <h3 className="headline headline-3 mt-1">{step.name}</h3>
          <p className="mt-2 max-w-xl">{step.text}</p>
          {step.kind === "course" &&
            reach &&
            route.canals &&
            reach.name.includes("Mapocho") && (
              <p className="meta mt-2 max-w-xl">
                {route.canals.name}: {route.canals.role.toLowerCase()}.
              </p>
            )}
          <h4 className="mt-5 font-semibold">
            Última muestra DGA en el {courseInSentence(currentReach.name)}
          </h4>
          <div className="mt-1">
            <LatestSample sample={currentReach.sample} />
          </div>
          {stations.length > 0 && (
            <Disclosure
              key={step.id}
              title={
                stations.length === 1
                  ? `1 estación DGA ${stationsScope}`
                  : `${stations.length} estaciones DGA ${stationsScope}`
              }
            >
              <StationList stations={stations} />
            </Disclosure>
          )}
        </div>

        <div className="river-controls">
          <div className="flex gap-2">
            <Button
              className="button river-next"
              disabled={index === steps.length - 1}
              focusableWhenDisabled
              onClick={() => goTo(index + 1)}
            >
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M13.5 8h-11M7 3.5 2.5 8 7 12.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span>{index === 0 ? "Seguir el agua" : "Río abajo"}</span>
            </Button>
            <Button
              className="button river-back"
              disabled={index === 0}
              focusableWhenDisabled
              onClick={() => goTo(index - 1)}
            >
              <span>Río arriba</span>
              <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M2.5 8h11M9 3.5 13.5 8 9 12.5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Button>
          </div>
          <div className="mt-5">
            <Combobox
              value={commune?.name ?? null}
              onValueChange={(name: string | null) => {
                if (name) goTo(steps.findIndex((item) => item.id === name));
              }}
              itemToLabel={(value: string) => value}
              autoHighlight
              announcement={(change) =>
                change.type !== "results"
                  ? null
                  : change.count === 0
                    ? "Sin resultados"
                    : change.count === 1
                      ? "1 comuna"
                      : `${change.count} comunas`
              }
            >
              <ComboboxLabel className="block font-semibold">
                Ir directo a una comuna
              </ComboboxLabel>
              <div className="relative mt-2">
                <ComboboxInput
                  placeholder="Escribe o elige una comuna"
                  className="commune-input"
                  onFocus={(event) => event.currentTarget.select()}
                />
                <div className="absolute inset-y-0 right-0 flex">
                  <ComboboxClear
                    aria-label="Borrar comuna"
                    className="commune-button"
                  >
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 16 16"
                      aria-hidden="true"
                    >
                      <path
                        d="m4 4 8 8m0-8-8 8"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </ComboboxClear>
                  <ComboboxTrigger
                    aria-label="Ver todas las comunas"
                    className="commune-button"
                  >
                    <svg
                      className="h-4 w-4"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                    >
                      <path
                        d="m3.5 6 4.5 4.5L12.5 6"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </ComboboxTrigger>
                </div>
              </div>
              <ComboboxContent className="commune-popup">
                <ComboboxEmpty className="leading-snug [&:not(:empty)]:px-4 [&:not(:empty)]:py-3">
                  Los datos no describen un impacto para esa comuna.
                </ComboboxEmpty>
                <ComboboxList className="commune-list">
                  {route.communes.map((c) => (
                    <ComboboxItem
                      key={c.name}
                      value={c.name}
                      label={c.name}
                      keywords={[plain(c.name)]}
                      className="commune-item"
                    >
                      {c.name}
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </div>
        </div>
      </div>
    </div>
  );
}
