import { useEffect, useMemo, useRef, useState } from "react";
import type { EmergencyData, LabSample } from "../lib/types";
import type { EnVivo, Estado, Laboratorio, Reporte } from "../lib/envivo";
import type { Imagen, MapaGl, Seleccion } from "../lib/mapa-gl";
import {
  NIVELES,
  NIVELES_PH,
  PARAMETROS,
  TEMAS,
  diasEntre,
  leerParametro,
  muestrasAl,
  sumarDias,
  type ComunaMapa,
  type Lugar,
  type MuestraEnMapa,
  type Parametro,
} from "../lib/mapa";
import {
  NUBES_MAX,
  buscarPasadas,
  ultimaGoes,
  type Pasada,
} from "../lib/satelite";
import { formatDateCL, formatDateShortCL } from "../lib/format";

interface Props {
  muestras: LabSample[];
  estaciones: EmergencyData["affected_areas"]["dga_monitoring_stations"];
  lugares: Lugar[];
  comunas: ComunaMapa[];
  reporte: Reporte;
}

const INICIO = "2026-11-10";
const MINUTO = 60_000;
const MODOS: { id: Imagen["modo"]; label: string }[] = [
  { id: "detalle", label: "Detalle" },
  { id: "fecha", label: "Satélite por fecha" },
  { id: "nubes", label: "Nubes ahora" },
];

const diaEnChile = (momento: string | number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(
    new Date(momento),
  );
const horaCL = (iso: string) =>
  new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
function hace(iso: string, ahora: number): string {
  const minutos = Math.max(0, Math.round((ahora - Date.parse(iso)) / MINUTO));
  if (minutos < 1) return "recién";
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.round(minutos / 60);
  return horas < 48 ? `hace ${horas} h` : `hace ${Math.round(horas / 24)} días`;
}
const haceDias = (dias: number) =>
  dias === 0
    ? "del mismo día"
    : dias === 1
      ? "de 1 día antes"
      : `de ${dias} días antes`;

function DetalleMuestra({ item }: { item: MuestraEnMapa }) {
  const { sample, lectura, ubicacion } = item;
  return (
    <>
      <p className="mapa-panel-tipo">Muestra de agua, laboratorio DGA</p>
      <h2 className="mapa-panel-titulo">{ubicacion.nombre}</h2>
      <p className="mapa-lectura">
        <i className="nivel" style={{ background: lectura.color }} />
        <strong>{lectura.valor}</strong>
      </p>
      <p>{lectura.comparacion}.</p>
      <p className="suave">
        Tomada el {formatDateCL(sample.sample_date)}
        {sample.sample_time && `, ${sample.sample_time} h`}.
      </p>
      {item.historial.length > 1 && (
        <>
          <h3>En este punto</h3>
          <ul className="mapa-historial">
            {item.historial.map(({ fecha, lectura: previa }) => (
              <li key={fecha}>
                <span>{formatDateShortCL(fecha)}</span>
                <i className="nivel" style={{ background: previa.color }} />
                <span>{previa.valor}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>La misma muestra</h3>
      <dl className="mapa-valores">
        {PARAMETROS.map(({ key, label }) => {
          const valor = leerParametro(sample, key);
          return (
            <div key={key}>
              <dt>{label}</dt>
              <dd>
                {valor ? (
                  <>
                    <i className="nivel" style={{ background: valor.color }} />
                    {valor.valor}
                  </>
                ) : (
                  "Sin dato"
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="suave">{ubicacion.nota}</p>
      <p>
        <a href={sample.pdf_url} rel="noreferrer">
          Informe {sample.report} (PDF)
        </a>
      </p>
    </>
  );
}

function DetalleLugar({
  lugar,
  manganeso,
}: {
  lugar: Lugar;
  manganeso?: Estado;
}) {
  return (
    <>
      <p className="mapa-panel-tipo">{TEMAS[lugar.tema]}</p>
      <h2 className="mapa-panel-titulo">{lugar.nombre}</h2>
      {manganeso && (
        <p className="mapa-destacado">
          <strong>{manganeso.valor}</strong> {manganeso.detalle}{" "}
          <span className="suave">{manganeso.fuente}</span>
        </p>
      )}
      <ul className="mapa-hechos">
        {lugar.hechos.map((hecho) => (
          <li key={hecho.texto}>
            <p>{hecho.texto}</p>
            <p className="suave">
              {hecho.fecha && `${hecho.fecha}. `}
              <a href={hecho.fuente} rel="noreferrer">
                {hecho.host}
              </a>
            </p>
          </li>
        ))}
      </ul>
      {lugar.aproximado && <p className="suave">{lugar.aproximado}</p>}
    </>
  );
}

export default function MapaVivo({
  muestras: guardadas,
  estaciones,
  lugares,
  comunas,
  reporte,
}: Props) {
  const [hoy, setHoy] = useState(() => diaEnChile(reporte.consultado));
  const [fechaElegida, setFecha] = useState<string | null>(null);
  const [corriendo, setCorriendo] = useState(false);
  const [parametro, setParametro] = useState<Parametro>("manganese_mg_l");
  const [capas, setCapas] = useState({
    comunas: true,
    canales: true,
    lugares: true,
  });
  const [relieve, setRelieve] = useState(false);
  const [modo, setModo] = useState<Imagen["modo"]>("detalle");
  const [pasadas, setPasadas] = useState<Pasada[] | "error" | null>(null);
  const [pasadaElegida, setPasada] = useState<string | null>(null);
  const [goes, setGoes] = useState<string | "error" | null>(null);
  const [laboratorio, setLaboratorio] = useState<Laboratorio | null>(null);
  const [ahora, setAhora] = useState(0);
  const [seleccion, setSeleccion] = useState<Seleccion | null>(null);
  const [mapa, setMapa] = useState<MapaGl | "error" | null>(null);
  const lienzo = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const gl = mapa === "error" ? null : mapa;

  const fecha = fechaElegida ?? hoy;
  const samples = laboratorio?.muestras ?? guardadas;
  const { enMapa, sinLugar } = useMemo(
    () => muestrasAl(samples, estaciones, parametro, fecha),
    [samples, estaciones, parametro, fecha],
  );
  const manganeso =
    fecha === hoy && diaEnChile(reporte.consultado) === hoy
      ? reporte.estados.find((estado) =>
          /^[\d,.]+ mg\/L.*San Enrique/.test(estado.valor),
        )
      : undefined;

  const lista = Array.isArray(pasadas) ? pasadas : [];
  const pasada =
    lista.find((p) => p.fecha === pasadaElegida) ??
    lista.findLast((p) => p.nubes <= NUBES_MAX) ??
    lista.at(-1) ??
    null;
  const tapadas = pasada
    ? lista.filter((p) => p.fecha > pasada.fecha && p.nubes > NUBES_MAX).length
    : 0;

  useEffect(() => {
    let vigente = true;
    let creado: MapaGl | undefined;
    (async () => {
      try {
        const [{ crearMapa }, response] = await Promise.all([
          import("../lib/mapa-gl"),
          fetch("/api/mapa.json"),
        ]);
        if (!response.ok) throw new Error(`mapa.json: HTTP ${response.status}`);
        const geometria = await response.json();
        if (!vigente || !lienzo.current) return;
        creado = await crearMapa(lienzo.current, {
          geometria,
          comunas,
          lugares,
          alElegir: setSeleccion,
        });
        if (vigente) setMapa(creado);
        else creado.destruir();
      } catch (error) {
        console.error(error);
        if (vigente) setMapa("error");
      }
    })();
    return () => {
      vigente = false;
      creado?.destruir();
    };
  }, [comunas, lugares]);

  useEffect(() => {
    let ultima = 0;
    const consultar = async () => {
      setAhora(Date.now());
      setHoy(diaEnChile(Date.now()));
      if (document.hidden || Date.now() - ultima < 5 * MINUTO) return;
      ultima = Date.now();
      try {
        const response = await fetch("/api/en-vivo.json");
        if (!response.ok)
          throw new Error(`en-vivo.json: HTTP ${response.status}`);
        const nuevo: EnVivo = await response.json();
        if (nuevo.laboratorio) setLaboratorio(nuevo.laboratorio);
      } catch (error) {
        console.error(error);
      }
      setAhora(Date.now());
    };
    consultar();
    const reloj = setInterval(consultar, MINUTO);
    document.addEventListener("visibilitychange", consultar);
    return () => {
      clearInterval(reloj);
      document.removeEventListener("visibilitychange", consultar);
    };
  }, []);

  useEffect(() => {
    if (modo !== "fecha" || Array.isArray(pasadas)) return;
    const control = new AbortController();
    buscarPasadas(control.signal).then(setPasadas, (error) => {
      if (control.signal.aborted) return;
      console.error(error);
      setPasadas("error");
    });
    return () => control.abort();
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- con `pasadas`, un error se reintentaría sin parar
  }, [modo]);

  useEffect(() => {
    if (modo !== "nubes") return;
    const control = new AbortController();
    const pedir = () =>
      ultimaGoes(control.signal).then(setGoes, (error) => {
        if (control.signal.aborted) return;
        console.error(error);
        setGoes((previa) => previa ?? "error");
      });
    pedir();
    const reloj = setInterval(() => !document.hidden && pedir(), 5 * MINUTO);
    return () => {
      control.abort();
      clearInterval(reloj);
    };
  }, [modo]);

  useEffect(() => gl?.muestras(enMapa), [gl, enMapa]);
  useEffect(
    () =>
      gl?.lugares(
        manganeso
          ? {
              "san-enrique": `${manganeso.valor.match(/^[\d,.]+ mg\/L/)![0]} de manganeso`,
            }
          : {},
      ),
    [gl, manganeso],
  );
  useEffect(() => {
    gl?.imagen(
      modo === "fecha"
        ? { modo, pasada }
        : modo === "nubes"
          ? { modo, hora: goes === "error" ? null : goes }
          : { modo },
    );
  }, [gl, modo, pasada, goes]);
  useEffect(() => {
    for (const [capa, visible] of Object.entries(capas))
      gl?.capa(capa as keyof typeof capas, visible);
  }, [gl, capas]);
  useEffect(() => gl?.relieve(relieve), [gl, relieve]);
  useEffect(() => {
    gl?.elegir(seleccion);
  }, [gl, seleccion]);
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
  }, [seleccion]);

  useEffect(() => {
    if (!corriendo) return;
    const reloj = setTimeout(() => {
      const siguiente = sumarDias(fecha, 1);
      if (siguiente >= hoy) {
        setFecha(null);
        setCorriendo(false);
      } else setFecha(siguiente);
    }, 700);
    return () => clearTimeout(reloj);
  }, [corriendo, fecha, hoy]);

  function reproducir() {
    if (!corriendo && fecha >= hoy) setFecha(INICIO);
    setCorriendo(!corriendo);
  }
  function irA(lugar: Lugar) {
    setSeleccion({ tipo: "lugar", id: lugar.id });
    gl?.volar(lugar.punto, lugar.zoom);
    if (matchMedia("(max-width: 63.99rem)").matches)
      lienzo.current?.scrollIntoView({ block: "start" });
  }

  const lugar =
    seleccion?.tipo === "lugar"
      ? lugares.find((l) => l.id === seleccion.id)
      : undefined;
  const comuna =
    seleccion?.tipo === "comuna"
      ? comunas.find((c) => c.nombre === seleccion.id)
      : undefined;
  const muestra =
    seleccion?.tipo === "muestra"
      ? enMapa.find((m) => m.ubicacion.id === seleccion.id)
      : undefined;
  const hayDetalle = Boolean(lugar || comuna || muestra);
  const escala = parametro === "ph" ? NIVELES_PH : NIVELES;
  const nombreParametro = PARAMETROS.find((p) => p.key === parametro)!.label;

  const pieImagen =
    modo === "detalle"
      ? "Imagen de referencia en alta resolución. No muestra el estado actual."
      : modo === "nubes"
        ? goes === "error"
          ? "La NASA no respondió. Se ve la imagen de referencia."
          : goes
            ? `GOES-19, ${horaCL(goes)} h (${hace(goes, ahora)}). Se actualiza cada 10 minutos.`
            : "Buscando la última imagen…"
        : pasadas === "error"
          ? "El catálogo de Sentinel-2 no respondió. Se ve la imagen de referencia."
          : pasada
            ? `Sentinel-2, ${formatDateCL(pasada.fecha)}, ${pasada.nubes}% de nubes en la cordillera.${tapadas ? ` Las ${tapadas} pasadas siguientes salieron nubladas.` : ""}`
            : "Buscando pasadas del satélite…";

  return (
    <div className="mapa-vivo">
      <div className="mapa-controles">
        <fieldset className="mapa-modos">
          <legend>Imagen</legend>
          <div>
            {MODOS.map(({ id, label }) => (
              <label key={id}>
                <input
                  type="radio"
                  name="imagen"
                  checked={modo === id}
                  onChange={() => setModo(id)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {modo === "fecha" && lista.length > 0 && (
          <label className="mapa-campo">
            Pasada
            <select
              value={pasada?.fecha}
              onChange={(event) => setPasada(event.target.value)}
            >
              {lista.toReversed().map((p) => (
                <option key={p.fecha} value={p.fecha}>
                  {formatDateShortCL(p.fecha)}, {p.nubes}% nubes
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="mapa-campo">
          Medición
          <select
            value={parametro}
            onChange={(event) => setParametro(event.target.value as Parametro)}
          >
            {PARAMETROS.map(({ key, label }) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mapa-cuerpo">
        <div className="mapa-marco">
          <div ref={lienzo} className="mapa-lienzo" />
          {!gl && (
            <p className="mapa-aviso" role="status">
              {mapa === "error"
                ? "Este navegador no pudo mostrar el mapa. La misma información está más abajo."
                : "Cargando el mapa…"}
            </p>
          )}
          <p className="mapa-pie" role="status">
            {pieImagen}
          </p>
          <div className="mapa-leyenda">
            <p>
              {parametro === "ph"
                ? "pH frente al rango de riego"
                : `${nombreParametro} frente al límite de riego`}
            </p>
            <ul>
              {escala.map(({ color, label }) => (
                <li key={label}>
                  <i className="nivel" style={{ background: color }} />
                  {label}
                </li>
              ))}
            </ul>
            <ul>
              <li>
                <i className="linea" data-recibe="" />
                Cauce aguas abajo de la descarga
              </li>
              <li>
                <i className="linea" />
                Otros cauces
              </li>
              {capas.canales && (
                <li>
                  <i className="linea" data-canal="" />
                  Canales con muestras
                </li>
              )}
            </ul>
            <fieldset className="mapa-capas">
              <legend>Mostrar</legend>
              {(["lugares", "comunas", "canales"] as const).map((capa) => (
                <label key={capa}>
                  <input
                    type="checkbox"
                    checked={capas[capa]}
                    onChange={() =>
                      setCapas({ ...capas, [capa]: !capas[capa] })
                    }
                  />
                  {capa.charAt(0).toUpperCase() + capa.slice(1)}
                </label>
              ))}
              <label>
                <input
                  type="checkbox"
                  checked={relieve}
                  onChange={() => setRelieve(!relieve)}
                />
                Relieve 3D
              </label>
            </fieldset>
          </div>
        </div>

        <aside
          ref={panel}
          className="mapa-panel"
          aria-live="polite"
          aria-label="Detalle"
        >
          {hayDetalle && (
            <button
              type="button"
              className="mapa-volver"
              onClick={() => {
                setSeleccion(null);
                gl?.verTodo();
              }}
            >
              ← Ver toda la cuenca
            </button>
          )}
          {lugar && (
            <DetalleLugar
              lugar={lugar}
              manganeso={lugar.id === "san-enrique" ? manganeso : undefined}
            />
          )}
          {muestra && <DetalleMuestra item={muestra} />}
          {comuna && (
            <>
              <p className="mapa-panel-tipo">Comuna</p>
              <h2 className="mapa-panel-titulo">{comuna.nombre}</h2>
              <p>{comuna.impacto}.</p>
            </>
          )}
          {!hayDetalle && (
            <>
              <section className="mapa-estado">
                <h2 className="mapa-panel-titulo">Estado del día</h2>
                <p className="suave">
                  Copia del {formatDateCL(diaEnChile(reporte.consultado))},{" "}
                  {horaCL(reporte.consultado)} h
                  {ahora > 0 && ` (${hace(reporte.consultado, ahora)})`}.{" "}
                  <a href="https://www.gob.cl/reportemapocho/" rel="noreferrer">
                    Ver el reporte actual
                  </a>
                </p>
                <dl>
                  {reporte.estados.map((estado) => (
                    <div key={estado.titulo}>
                      <dt>
                        {estado.titulo.charAt(0) +
                          estado.titulo.slice(1).toLowerCase()}
                      </dt>
                      <dd>
                        {estado.valor}{" "}
                        <span className="suave">{estado.fuente}</span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
              <h2 className="mapa-panel-titulo">De la mina al mar</h2>
              <ul className="mapa-lugares">
                {lugares.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => irA(item)}>
                      <span>{item.nombre}</span>
                      <span className="suave">{TEMAS[item.tema]}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {sinLugar.length > 0 && (
                <>
                  <h3>Muestras sin punto en el mapa</h3>
                  <p className="suave">
                    La DGA las publicó sin coordenadas. {nombreParametro},
                    última de cada lugar:
                  </p>
                  <ul className="mapa-sin-lugar">
                    {sinLugar.map(({ sample, lectura }) => (
                      <li key={sample.station}>
                        <i
                          className="nivel"
                          style={{ background: lectura.color }}
                        />
                        <span>
                          {sample.station}
                          <span className="suave">
                            {formatDateShortCL(sample.sample_date)}
                          </span>
                        </span>
                        <a href={sample.pdf_url} rel="noreferrer">
                          {lectura.valor}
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

      <section className="mapa-tiempo" aria-label="Línea de tiempo">
        <button type="button" onClick={reproducir}>
          {corriendo ? "Pausar" : "Reproducir"}
        </button>
        <div>
          <label htmlFor="mapa-fecha">
            Muestras hasta el <strong>{formatDateCL(fecha)}</strong>
            {fecha === hoy && " (hoy)"}
          </label>
          <input
            id="mapa-fecha"
            type="range"
            min={0}
            max={diasEntre(INICIO, hoy)}
            value={diasEntre(INICIO, fecha)}
            aria-valuetext={formatDateCL(fecha)}
            onChange={(event) => {
              setCorriendo(false);
              const nueva = sumarDias(INICIO, Number(event.target.value));
              setFecha(nueva >= hoy ? null : nueva);
            }}
          />
        </div>
      </section>
      <p className="mapa-recuento suave" role="status">
        {enMapa.length === 0
          ? sinLugar.length > 0
            ? "Las muestras publicadas hasta esta fecha no tienen punto en el mapa. Están en la lista."
            : "No hay muestras publicadas hasta esta fecha."
          : `${enMapa.length === 1 ? "1 punto" : `${enMapa.length} puntos`} con muestra. La más reciente es ${haceDias(Math.min(...enMapa.map((m) => m.dias)))}; las de más de una semana tienen el borde tenue.`}
      </p>
    </div>
  );
}
