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
import type { Course, Ruta, Station } from "../lib/river";

const plain = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const cauceEnFrase = (name: string) =>
  name.replace(/^Estero \/ /, "").replace(/^R/, "r");

function Desplegable({
  titulo,
  children,
}: {
  titulo: ReactNode;
  children: ReactNode;
}) {
  return (
    <Collapsible className="desp">
      <CollapsibleTrigger className="desp-boton">
        <span>{titulo}</span>
        <svg
          className="desp-flecha"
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
      <CollapsiblePanel className="desp-cuerpo">{children}</CollapsiblePanel>
    </Collapsible>
  );
}

function Estaciones({ stations }: { stations: Station[] }) {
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

function Muestra({ sample }: { sample: Course["sample"] }) {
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
          className="inline-flex min-h-11 items-center enlace"
          href={sample.pdf}
          rel="noreferrer"
        >
          Informe {sample.report} (PDF)
        </a>
        <a
          className="inline-flex min-h-11 items-center enlace"
          href="/laboratorio"
        >
          Ver todas las muestras
        </a>
      </p>
    </>
  );
}

const DURACION = 300;
const PASOS_RANGO = 1000;
const salida = (k: number) => 1 - (1 - k) ** 3;

export default function RioExplorer({ ruta }: { ruta: Ruta }) {
  const { pasos } = ruta;
  const puntos = useMemo(
    () => ruta.puntos.split(" ").map((punto) => punto.split(",").map(Number)),
    [ruta.puntos],
  );
  const [t, setT] = useState(0);
  const [indice, setIndice] = useState(0);
  const [nombreEstacion] = useState(() => createTooltipController<string>());
  const cuadro = useRef(0);

  useEffect(() => () => cancelAnimationFrame(cuadro.current), []);

  function ir(i: number) {
    if (i < 0 || i >= pasos.length) return;
    cancelAnimationFrame(cuadro.current);
    setIndice(i);
    const a = t,
      b = pasos[i].t;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || a === b)
      return setT(b);
    const inicio = performance.now();
    const paso = (ahora: number) => {
      const k = Math.min(1, (ahora - inicio) / DURACION);
      setT(a + (b - a) * salida(k));
      if (k < 1) cuadro.current = requestAnimationFrame(paso);
    };
    cuadro.current = requestAnimationFrame(paso);
  }

  function mover(valor: number, razon: string) {
    if (razon === "step-key" || razon === "accessibility-adjust") {
      if (valor <= 0) return ir(0);
      if (valor >= PASOS_RANGO) return ir(pasos.length - 1);
      return ir(indice + (valor > t * PASOS_RANGO ? 1 : -1));
    }
    cancelAnimationFrame(cuadro.current);
    setT(valor / PASOS_RANGO);
    setIndice(
      Math.max(
        0,
        pasos.findLastIndex((paso) => paso.t <= valor / PASOS_RANGO + 0.002),
      ),
    );
  }

  const todo = useMemo(
    () => puntos.map(([x, y]) => `${x},${y}`).join(" "),
    [puntos],
  );
  const frente = useMemo(() => {
    const i = Math.max(
      1,
      puntos.findIndex((p) => p[2] >= t),
    );
    const [a, b] = [puntos[i - 1], puntos[i]];
    const k = (t - a[2]) / (b[2] - a[2] || 1);
    return { i, x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k };
  }, [puntos, t]);
  const avance = `${puntos
    .slice(0, frente.i)
    .map(([x, y]) => `${x},${y}`)
    .join(" ")} ${frente.x.toFixed(2)},${frente.y.toFixed(2)}`;

  const paso = pasos[indice];
  const enViaje = Math.abs(t - paso.t) > 0.002;
  const enOrigen = indice === 0 && t === 0;
  const marcador = frente;
  const tramo = ruta.tramos.find((item) => item.id === paso.cauce);
  const comuna =
    paso.tipo === "comuna"
      ? ruta.comunas.find((c) => c.name === paso.id)
      : undefined;
  const tramoActual = tramo ?? ruta.tramos[0];
  const idsEstaciones = comuna
    ? comuna.estaciones
    : paso.tipo === "cauce"
      ? tramoActual.estaciones
      : [];
  const estaciones = ruta.estaciones.filter((station) =>
    idsEstaciones.includes(station.id),
  );
  const dondeEstaciones = comuna ? "en la comuna" : "en este cauce";

  return (
    <div className="rec">
      <div className="rec-vista">
        <div
          className="rec-mapa"
          style={{ aspectRatio: ruta.ratio }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none">
            {ruta.contexto.map((linea) => (
              <polyline
                key={linea.slice(0, 24)}
                className="rec-contexto"
                points={linea}
              />
            ))}
            <polyline className="rec-cauce" points={todo} />
            {!enOrigen && <polyline className="rec-avance" points={avance} />}
            {!enOrigen && <polyline className="rec-flujo" points={avance} />}
          </svg>
          <span className="rec-ref" style={{ right: "2.5%", top: "58%" }}>
            Cordillera
            <br />
            de los Andes
          </span>
          <span className="rec-ref" style={{ left: "2%", top: "12%" }}>
            Océano
            <br />
            Pacífico
          </span>
          <span
            className="rec-ref rec-ref-ciudad"
            style={{
              left: `${ruta.santiago.x}%`,
              top: `${ruta.santiago.y + 7}%`,
            }}
          >
            Santiago
          </span>
          {ruta.estaciones.map((station) => (
            <TooltipTrigger
              key={station.id}
              controller={nombreEstacion}
              payload={station.name}
              aria-label={`Estación DGA: ${station.name}`}
              tabIndex={-1}
              className="rec-estacion"
              data-activa={
                String(station.course) === tramoActual.id ? "" : undefined
              }
              style={{ left: `${station.x}%`, top: `${station.y}%` }}
            />
          ))}
          {ruta.comunas.map((c) => (
            // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- atajo para el mouse; con teclado se usa el control deslizante
            <i
              key={c.name}
              className="rec-punto"
              data-pasado={c.t <= t + 0.002 ? "" : undefined}
              style={{ left: `${c.x}%`, top: `${c.y}%` }}
              onClick={() => ir(pasos.findIndex((item) => item.id === c.name))}
            />
          ))}
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- atajo para el mouse; con teclado se usa el control deslizante */}
          <i
            className="rec-origen"
            data-actual={enOrigen ? "" : undefined}
            style={{ left: `${ruta.origen.x}%`, top: `${ruta.origen.y}%` }}
            onClick={() => ir(0)}
          />
          <span
            className="rec-origen-nombre"
            style={{ left: `${ruta.origen.x}%`, top: `${ruta.origen.y}%` }}
          >
            {ruta.origen.corto}
          </span>
          {!enOrigen && (
            <i
              className="rec-marcador"
              style={{ left: `${marcador.x}%`, top: `${marcador.y}%` }}
            />
          )}
          {indice > 0 && !enViaje && (
            <span
              className="rec-etiqueta"
              data-lado={marcador.x > 55 ? "izquierda" : "derecha"}
              style={{ left: `${marcador.x}%`, top: `${marcador.y}%` }}
            >
              {paso.nombre}
            </span>
          )}
        </div>

        <Tooltip controller={nombreEstacion} toggleable delay={150}>
          <TooltipContent<string> className="rec-tip" sideOffset={8}>
            {(state) => (state.payload ? `Estación DGA: ${state.payload}` : "")}
          </TooltipContent>
        </Tooltip>
        <div className="rec-pista">
          <span className="meta">Mar</span>
          <div className="rec-carril" dir="rtl">
            <Slider
              value={Math.round(t * PASOS_RANGO)}
              min={0}
              max={PASOS_RANGO}
              step={1}
              format={() => paso.nombre}
              onValueChange={(valor, details) =>
                mover(valor as number, details.reason)
              }
            >
              <SliderControl>
                <SliderTrack>
                  <span className="rec-marcas" aria-hidden="true">
                    {pasos.map((item) => (
                      <i
                        key={item.id}
                        data-tipo={item.tipo}
                        data-pasado={item.t <= t + 0.002 ? "" : undefined}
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
        <ul className="rec-leyenda meta" aria-hidden="true">
          <li>
            <i className="rec-punto rec-clave" />
            Comunas
          </li>
          <li>
            <i className="rec-estacion rec-clave" data-activa="" />
            <span>
              Estaciones DGA{" "}
              <span className="rec-larga">
                del {cauceEnFrase(tramoActual.name)}
              </span>
              <span className="rec-corta">del cauce</span>
            </span>
          </li>
          <li>
            <i className="rec-estacion rec-clave" />
            <span>
              Otras<span className="rec-larga"> estaciones DGA</span>
            </span>
          </li>
        </ul>
      </div>

      <div className="rec-pie">
        <div className="rec-ficha" role="status">
          <p className="meta">
            Parada {indice + 1} de {pasos.length}
            {paso.tipo === "origen" && " · Donde empieza"}
            {paso.tipo === "cauce" && " · Cauce"}
            {paso.tipo === "comuna" && tramo && ` · Comuna, ${tramo.name}`}
          </p>
          <h3 className="titular titular-3 mt-1">{paso.nombre}</h3>
          <p className="mt-2 max-w-xl">{paso.texto}</p>
          {paso.tipo === "cauce" &&
            tramo &&
            ruta.canales &&
            tramo.name.includes("Mapocho") && (
              <p className="meta mt-2 max-w-xl">
                {ruta.canales.name}: {ruta.canales.role.toLowerCase()}.
              </p>
            )}
          <h4 className="mt-5 font-semibold">
            Última muestra DGA en el {cauceEnFrase(tramoActual.name)}
          </h4>
          <div className="mt-1">
            <Muestra sample={tramoActual.sample} />
          </div>
          {estaciones.length > 0 && (
            <Desplegable
              key={paso.id}
              titulo={
                estaciones.length === 1
                  ? `1 estación DGA ${dondeEstaciones}`
                  : `${estaciones.length} estaciones DGA ${dondeEstaciones}`
              }
            >
              <Estaciones stations={estaciones} />
            </Desplegable>
          )}
        </div>

        <div className="rec-mandos">
          <div className="flex gap-2">
            <Button
              className="boton rec-seguir"
              disabled={indice === pasos.length - 1}
              focusableWhenDisabled
              onClick={() => ir(indice + 1)}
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
              <span>{indice === 0 ? "Seguir el agua" : "Río abajo"}</span>
            </Button>
            <Button
              className="boton rec-volver"
              disabled={indice === 0}
              focusableWhenDisabled
              onClick={() => ir(indice - 1)}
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
              value={comuna?.name ?? null}
              onValueChange={(name: string | null) => {
                if (name) ir(pasos.findIndex((item) => item.id === name));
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
                  className="comuna-input"
                  onFocus={(event) => event.currentTarget.select()}
                />
                <div className="absolute inset-y-0 right-0 flex">
                  <ComboboxClear
                    aria-label="Borrar comuna"
                    className="comuna-btn"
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
                    className="comuna-btn"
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
              <ComboboxContent className="comuna-popup">
                <ComboboxEmpty className="leading-snug [&:not(:empty)]:px-4 [&:not(:empty)]:py-3">
                  Los datos no describen un impacto para esa comuna.
                </ComboboxEmpty>
                <ComboboxList className="comuna-list">
                  {ruta.comunas.map((c) => (
                    <ComboboxItem
                      key={c.name}
                      value={c.name}
                      label={c.name}
                      keywords={[plain(c.name)]}
                      className="comuna-item"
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
