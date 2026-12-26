import { useEffect, useMemo, useRef, useState } from "react";
import type { EmergencyData, LabSample } from "../lib/types";
import type {
  LiveData,
  StatusItem,
  Laboratory,
  DailyReport,
} from "../lib/live-data";
import type { MapImage, MapLayer, MapView, Selection } from "../lib/map-gl";
import {
  LEVELS,
  PH_LEVELS,
  PARAMETERS,
  TOPICS,
  daysBetween,
  readParameter,
  samplesUpTo,
  addDays,
  type MapCommune,
  type Place,
  type MappedSample,
  type Parameter,
} from "../lib/map";
import {
  MAX_CLOUDS,
  fetchPasses,
  latestGoesTime,
  type SatellitePass,
} from "../lib/satellite";
import { formatDateCL, formatDateShortCL } from "../lib/format";

interface Props {
  samples: LabSample[];
  stations: EmergencyData["affected_areas"]["dga_monitoring_stations"];
  places: Place[];
  communes: MapCommune[];
  report: DailyReport;
}

const START_DATE = "2026-11-10";
const MINUTE = 60_000;
const IMAGE_MODES: { id: MapImage["mode"]; label: string }[] = [
  { id: "detail", label: "Detalle" },
  { id: "date", label: "Satélite por fecha" },
  { id: "clouds", label: "Nubes ahora" },
];

const MAP_LAYERS: { id: MapLayer; label: string }[] = [
  { id: "places", label: "Lugares" },
  { id: "communes", label: "Comunas" },
  { id: "canals", label: "Canales" },
];

const dayInChile = (instant: string | number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(
    new Date(instant),
  );
const timeCL = (iso: string) =>
  new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
function timeAgo(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / MINUTE));
  if (minutes < 1) return "recién";
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `hace ${hours} h` : `hace ${Math.round(hours / 24)} días`;
}
const daysBefore = (days: number) =>
  days === 0
    ? "del mismo día"
    : days === 1
      ? "de 1 día antes"
      : `de ${days} días antes`;

function SampleDetail({ item }: { item: MappedSample }) {
  const { sample, reading, location } = item;
  return (
    <>
      <p className="map-panel-kind">Muestra de agua, laboratorio DGA</p>
      <h2 className="map-panel-title">{location.name}</h2>
      <p className="map-reading">
        <i className="level-swatch" style={{ background: reading.color }} />
        <strong>{reading.value}</strong>
      </p>
      <p>{reading.comparison}.</p>
      <p className="muted">
        Tomada el {formatDateCL(sample.sample_date)}
        {sample.sample_time && `, ${sample.sample_time} h`}.
      </p>
      {item.history.length > 1 && (
        <>
          <h3>En este punto</h3>
          <ul className="map-history">
            {item.history.map(({ date, reading: previous }) => (
              <li key={date}>
                <span>{formatDateShortCL(date)}</span>
                <i
                  className="level-swatch"
                  style={{ background: previous.color }}
                />
                <span>{previous.value}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>La misma muestra</h3>
      <dl className="map-values">
        {PARAMETERS.map(({ key, label }) => {
          const value = readParameter(sample, key);
          return (
            <div key={key}>
              <dt>{label}</dt>
              <dd>
                {value ? (
                  <>
                    <i
                      className="level-swatch"
                      style={{ background: value.color }}
                    />
                    {value.value}
                  </>
                ) : (
                  "Sin dato"
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="muted">{location.note}</p>
      <p>
        <a href={sample.pdf_url} rel="noreferrer">
          Informe {sample.report} (PDF)
        </a>
      </p>
    </>
  );
}

function PlaceDetail({
  place,
  manganese,
}: {
  place: Place;
  manganese?: StatusItem;
}) {
  return (
    <>
      <p className="map-panel-kind">{TOPICS[place.topic]}</p>
      <h2 className="map-panel-title">{place.name}</h2>
      {manganese && (
        <p className="map-highlight">
          <strong>{manganese.valor}</strong> {manganese.detalle}{" "}
          <span className="muted">{manganese.fuente}</span>
        </p>
      )}
      <ul className="map-facts">
        {place.facts.map((fact) => (
          <li key={fact.text}>
            <p>{fact.text}</p>
            <p className="muted">
              {fact.date && `${fact.date}. `}
              <a href={fact.source} rel="noreferrer">
                {fact.host}
              </a>
            </p>
          </li>
        ))}
      </ul>
      {place.approximate && <p className="muted">{place.approximate}</p>}
    </>
  );
}

export default function LiveMap({
  samples: savedSamples,
  stations,
  places,
  communes,
  report,
}: Props) {
  const [today, setToday] = useState(() => dayInChile(report.consultado));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [parameter, setParameter] = useState<Parameter>("manganese_mg_l");
  const [layers, setLayers] = useState({
    communes: true,
    canals: true,
    places: true,
  });
  const [terrain, setTerrain] = useState(false);
  const [mode, setMode] = useState<MapImage["mode"]>("detail");
  const [passes, setPasses] = useState<SatellitePass[] | "error" | null>(null);
  const [selectedPass, setSelectedPass] = useState<string | null>(null);
  const [goes, setGoes] = useState<string | "error" | null>(null);
  const [laboratory, setLaboratory] = useState<Laboratory | null>(null);
  const [now, setNow] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [mapView, setMapView] = useState<MapView | "error" | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const gl = mapView === "error" ? null : mapView;

  const date = selectedDate ?? today;
  const samples = laboratory?.muestras ?? savedSamples;
  const { mapped, unmapped } = useMemo(
    () => samplesUpTo(samples, stations, parameter, date),
    [samples, stations, parameter, date],
  );
  const manganese =
    date === today && dayInChile(report.consultado) === today
      ? report.estados.find((status) =>
          /^[\d,.]+ mg\/L.*San Enrique/.test(status.valor),
        )
      : undefined;

  const passList = Array.isArray(passes) ? passes : [];
  const pass =
    passList.find((p) => p.date === selectedPass) ??
    passList.findLast((p) => p.clouds <= MAX_CLOUDS) ??
    passList.at(-1) ??
    null;
  const cloudyAfter = pass
    ? passList.filter((p) => p.date > pass.date && p.clouds > MAX_CLOUDS).length
    : 0;

  useEffect(() => {
    let active = true;
    let created: MapView | undefined;
    (async () => {
      try {
        const [{ createMap }, response] = await Promise.all([
          import("../lib/map-gl"),
          fetch("/api/mapa.json"),
        ]);
        if (!response.ok) throw new Error(`mapa.json: HTTP ${response.status}`);
        const geometry = await response.json();
        if (!active || !canvas.current) return;
        created = await createMap(canvas.current, {
          geometry,
          communes,
          places,
          onSelect: setSelection,
        });
        if (active) setMapView(created);
        else created.destroy();
      } catch (error) {
        console.error(error);
        if (active) setMapView("error");
      }
    })();
    return () => {
      active = false;
      created?.destroy();
    };
  }, [communes, places]);

  useEffect(() => {
    let last = 0;
    const poll = async () => {
      setNow(Date.now());
      setToday(dayInChile(Date.now()));
      if (document.hidden || Date.now() - last < 5 * MINUTE) return;
      last = Date.now();
      try {
        const response = await fetch("/api/en-vivo.json");
        if (!response.ok)
          throw new Error(`en-vivo.json: HTTP ${response.status}`);
        const updated: LiveData = await response.json();
        if (updated.laboratorio) setLaboratory(updated.laboratorio);
      } catch (error) {
        console.error(error);
      }
      setNow(Date.now());
    };
    poll();
    const timer = setInterval(poll, MINUTE);
    document.addEventListener("visibilitychange", poll);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);

  useEffect(() => {
    if (mode !== "date" || Array.isArray(passes)) return;
    const control = new AbortController();
    fetchPasses(control.signal).then(setPasses, (error) => {
      if (control.signal.aborted) return;
      console.error(error);
      setPasses("error");
    });
    return () => control.abort();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- with `passes` as a dependency, an error would retry forever
  }, [mode]);

  useEffect(() => {
    if (mode !== "clouds") return;
    const control = new AbortController();
    const request = () =>
      latestGoesTime(control.signal).then(setGoes, (error) => {
        if (control.signal.aborted) return;
        console.error(error);
        setGoes((previous) => previous ?? "error");
      });
    request();
    const timer = setInterval(() => !document.hidden && request(), 5 * MINUTE);
    return () => {
      control.abort();
      clearInterval(timer);
    };
  }, [mode]);

  useEffect(() => gl?.setSamples(mapped), [gl, mapped]);
  useEffect(
    () =>
      gl?.setPlaces(
        manganese
          ? {
              "san-enrique": `${manganese.valor.match(/^[\d,.]+ mg\/L/)![0]} de manganeso`,
            }
          : {},
      ),
    [gl, manganese],
  );
  useEffect(() => {
    gl?.setImage(
      mode === "date"
        ? { mode, pass }
        : mode === "clouds"
          ? { mode, time: goes === "error" ? null : goes }
          : { mode },
    );
  }, [gl, mode, pass, goes]);
  useEffect(() => {
    for (const [layer, visible] of Object.entries(layers))
      gl?.setLayerVisible(layer as keyof typeof layers, visible);
  }, [gl, layers]);
  useEffect(() => gl?.setTerrain(terrain), [gl, terrain]);
  useEffect(() => {
    gl?.select(selection);
  }, [gl, selection]);
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
  }, [selection]);

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      const next = addDays(date, 1);
      if (next >= today) {
        setSelectedDate(null);
        setPlaying(false);
      } else setSelectedDate(next);
    }, 700);
    return () => clearTimeout(timer);
  }, [playing, date, today]);

  function togglePlay() {
    if (!playing && date >= today) setSelectedDate(START_DATE);
    setPlaying(!playing);
  }
  function goToPlace(place: Place) {
    setSelection({ kind: "place", id: place.id });
    gl?.flyTo(place.point, place.zoom);
    if (matchMedia("(max-width: 63.99rem)").matches)
      canvas.current?.scrollIntoView({ block: "start" });
  }

  const place =
    selection?.kind === "place"
      ? places.find((l) => l.id === selection.id)
      : undefined;
  const commune =
    selection?.kind === "commune"
      ? communes.find((c) => c.name === selection.id)
      : undefined;
  const sample =
    selection?.kind === "sample"
      ? mapped.find((m) => m.location.id === selection.id)
      : undefined;
  const hasDetail = Boolean(place || commune || sample);
  const scale = parameter === "ph" ? PH_LEVELS : LEVELS;
  const parameterName = PARAMETERS.find((p) => p.key === parameter)!.label;

  const imageCaption =
    mode === "detail"
      ? "Imagen de referencia en alta resolución. No muestra el estado actual."
      : mode === "clouds"
        ? goes === "error"
          ? "La NASA no respondió. Se ve la imagen de referencia."
          : goes
            ? `GOES-19, ${timeCL(goes)} h (${timeAgo(goes, now)}). Se actualiza cada 10 minutos.`
            : "Buscando la última imagen…"
        : passes === "error"
          ? "El catálogo de Sentinel-2 no respondió. Se ve la imagen de referencia."
          : pass
            ? `Sentinel-2, ${formatDateCL(pass.date)}, ${pass.clouds}% de nubes en la cordillera.${cloudyAfter ? ` Las ${cloudyAfter} pasadas siguientes salieron nubladas.` : ""}`
            : "Buscando pasadas del satélite…";

  return (
    <div className="live-map">
      <div className="map-controls">
        <fieldset className="map-modes">
          <legend>Imagen</legend>
          <div>
            {IMAGE_MODES.map(({ id, label }) => (
              <label key={id}>
                <input
                  type="radio"
                  name="image"
                  checked={mode === id}
                  onChange={() => setMode(id)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {mode === "date" && passList.length > 0 && (
          <label className="map-field">
            Pasada
            <select
              value={pass?.date}
              onChange={(event) => setSelectedPass(event.target.value)}
            >
              {passList.toReversed().map((p) => (
                <option key={p.date} value={p.date}>
                  {formatDateShortCL(p.date)}, {p.clouds}% nubes
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="map-field">
          Medición
          <select
            value={parameter}
            onChange={(event) => setParameter(event.target.value as Parameter)}
          >
            {PARAMETERS.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="map-body">
        <div className="map-frame">
          <div ref={canvas} className="map-canvas" />
          {!gl && (
            <p className="map-notice" role="status">
              {mapView === "error"
                ? "Este navegador no pudo mostrar el mapa. La misma información está más abajo."
                : "Cargando el mapa…"}
            </p>
          )}
          <p className="map-caption" role="status">
            {imageCaption}
          </p>
          <div className="map-legend">
            <p>
              {parameter === "ph"
                ? "pH frente al rango de riego"
                : `${parameterName} frente al límite de riego`}
            </p>
            <ul>
              {scale.map(({ color, label }) => (
                <li key={label}>
                  <i className="level-swatch" style={{ background: color }} />
                  {label}
                </li>
              ))}
            </ul>
            <ul>
              <li>
                <i className="line-swatch" data-downstream="" />
                Cauce aguas abajo de la descarga
              </li>
              <li>
                <i className="line-swatch" />
                Otros cauces
              </li>
              {layers.canals && (
                <li>
                  <i className="line-swatch" data-canal="" />
                  Canales con muestras
                </li>
              )}
            </ul>
            <fieldset className="map-layers">
              <legend>Mostrar</legend>
              {MAP_LAYERS.map(({ id: layer, label }) => (
                <label key={layer}>
                  <input
                    type="checkbox"
                    checked={layers[layer]}
                    onChange={() =>
                      setLayers({ ...layers, [layer]: !layers[layer] })
                    }
                  />
                  {label}
                </label>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={terrain}
                  onChange={() => setTerrain(!terrain)}
                />
                Relieve 3D
              </label>
            </fieldset>
          </div>
        </div>

        <aside
          ref={panel}
          className="map-panel"
          aria-live="polite"
          aria-label="Detalle"
        >
          {hasDetail && (
            <button
              type="button"
              className="map-back"
              onClick={() => {
                setSelection(null);
                gl?.fitBasin();
              }}
            >
              ← Ver toda la cuenca
            </button>
          )}
          {place && (
            <PlaceDetail
              place={place}
              manganese={place.id === "san-enrique" ? manganese : undefined}
            />
          )}
          {sample && <SampleDetail item={sample} />}
          {commune && (
            <>
              <p className="map-panel-kind">Comuna</p>
              <h2 className="map-panel-title">{commune.name}</h2>
              <p>{commune.impact}.</p>
            </>
          )}
          {!hasDetail && (
            <>
              <section className="map-status">
                <h2 className="map-panel-title">Estado del día</h2>
                <p className="muted">
                  Copia del {formatDateCL(dayInChile(report.consultado))},{" "}
                  {timeCL(report.consultado)} h
                  {now > 0 && ` (${timeAgo(report.consultado, now)})`}.{" "}
                  <a href="https://www.gob.cl/reportemapocho/" rel="noreferrer">
                    Ver el reporte actual
                  </a>
                </p>
                <dl>
                  {report.estados.map((status) => (
                    <div key={status.titulo}>
                      <dt>
                        {status.titulo.charAt(0) +
                          status.titulo.slice(1).toLowerCase()}
                      </dt>
                      <dd>
                        {status.valor}{" "}
                        <span className="muted">{status.fuente}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
              <h2 className="map-panel-title">De la mina al mar</h2>
              <ul className="map-places">
                {places.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => goToPlace(item)}>
                      <span>{item.name}</span>
                      <span className="muted">{TOPICS[item.topic]}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {unmapped.length > 0 && (
                <>
                  <h3>Muestras sin punto en el mapa</h3>
                  <p className="muted">
                    La DGA las publicó sin coordenadas. {parameterName}, última
                    de cada lugar:
                  </p>
                  <ul className="map-unmapped">
                    {unmapped.map(({ sample, reading }) => (
                      <li key={sample.station}>
                        <i
                          className="level-swatch"
                          style={{ background: reading.color }}
                        />
                        <span>
                          {sample.station}
                          <span className="muted">
                            {formatDateShortCL(sample.sample_date)}
                          </span>
                        </span>
                        <a href={sample.pdf_url} rel="noreferrer">
                          {reading.value}
                        </a>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
        </aside>
      </div>

      <section className="map-timeline" aria-label="Línea de tiempo">
        <button type="button" onClick={togglePlay}>
          {playing ? "Pausar" : "Reproducir"}
        </button>
        <div>
          <label htmlFor="map-date">
            Muestras hasta el <strong>{formatDateCL(date)}</strong>
            {date === today && " (hoy)"}
          </label>
          <input
            id="map-date"
            type="range"
            min={0}
            max={daysBetween(START_DATE, today)}
            value={daysBetween(START_DATE, date)}
            aria-valuetext={formatDateCL(date)}
            onChange={(event) => {
              setPlaying(false);
              const next = addDays(START_DATE, Number(event.target.value));
              setSelectedDate(next >= today ? null : next);
            }}
          />
        </div>
      </section>
      <p className="map-count muted" role="status">
        {mapped.length === 0
          ? unmapped.length > 0
            ? "Las muestras publicadas hasta esta fecha no tienen punto en el mapa. Están en la lista."
            : "No hay muestras publicadas hasta esta fecha."
          : `${mapped.length === 1 ? "1 punto" : `${mapped.length} puntos`} con muestra. La más reciente es ${daysBefore(Math.min(...mapped.map((m) => m.days)))}; las de más de una semana tienen el borde tenue.`}
      </p>
    </div>
  );
}
