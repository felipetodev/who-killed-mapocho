// Datos del mapa: niveles según la norma de riego, ubicación de las muestras y lugares afectados.
import type { EmergencyData, LabNumericField, LabSample } from "./types";
import { formatAsOf, formatDateCL, hostFromUrl } from "./format";
import { parseLabValue, sampleSortKey } from "./lab";

export type Punto = [lon: number, lat: number];

/** Límites para riego de la NCh1333 (Tabla 1 y punto 6.1.1). */
export const NORMA_URL = "https://ciperchile.cl/pdfs/11-2013/norovirus/NCh1333-1978_Mod-1987.pdf";
export const PARAMETROS = [
  { key: "manganese_mg_l", label: "Manganeso", limite: 0.2 },
  { key: "copper_mg_l", label: "Cobre", limite: 0.2 },
  { key: "aluminum_mg_l", label: "Aluminio", limite: 5 },
  { key: "iron_mg_l", label: "Hierro", limite: 5 },
  { key: "sulfate_mg_l", label: "Sulfatos", limite: 250 },
  { key: "ph", label: "pH", limite: null },
] as const satisfies readonly { key: LabNumericField; label: string; limite: number | null }[];
export type Parametro = (typeof PARAMETROS)[number]["key"];
export const PH_MIN = 5.5;
export const PH_MAX = 9;

export const NIVELES = [
  { color: "#cfe6ea", label: "Dentro del límite" },
  { color: "#e8976b", label: "Hasta 5 veces" },
  { color: "#cf5a2a", label: "5 a 25 veces" },
  { color: "#a02a1c", label: "25 a 100 veces" },
  { color: "#650f14", label: "Más de 100 veces" },
] as const;
export const NIVELES_PH = [
  { color: NIVELES[0].color, label: "Entre 5,5 y 9,0" },
  { color: NIVELES[3].color, label: "Fuera del rango" },
] as const;

const decimal = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });
const entero = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });

export interface Lectura {
  /** Valor literal del laboratorio, con unidad. */
  valor: string;
  /** Texto corto para la etiqueta del mapa. */
  corto: string;
  /** Comparación con la norma, en palabras. */
  comparacion: string;
  nivel: number;
  color: string;
}

export function leerParametro(sample: LabSample, key: Parametro): Lectura | null {
  const { kind, value, display } = parseLabValue(sample[key]);
  if (value === null) return null;
  if (key === "ph") {
    const dentro = value >= PH_MIN && value <= PH_MAX;
    return {
      valor: `pH ${display}`, corto: display, nivel: dentro ? 0 : 3, color: NIVELES_PH[dentro ? 0 : 1].color,
      comparacion: dentro ? "Dentro del rango de riego (5,5 a 9,0)" : value < PH_MIN ? "Más ácido que el rango de riego (5,5 a 9,0)" : "Más alcalino que el rango de riego (5,5 a 9,0)",
    };
  }
  const limite = PARAMETROS.find((p) => p.key === key)!.limite!;
  const veces = value / limite;
  const nivel = kind === "below" || veces <= 1 ? 0 : veces <= 5 ? 1 : veces <= 25 ? 2 : veces <= 100 ? 3 : 4;
  const cifra = veces < 10 ? decimal.format(veces) : entero.format(veces);
  return {
    valor: `${display} mg/L`, corto: nivel === 0 ? "≤ límite" : `${cifra}×`, nivel, color: NIVELES[nivel].color,
    comparacion: nivel === 0 ? `Dentro del límite de riego (${decimal.format(limite)} mg/L)` : `${cifra} veces el límite de riego (${decimal.format(limite)} mg/L)`,
  };
}

export interface Ubicacion { id: string; nombre: string; punto: Punto; nota: string }

const plain = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const REGISTRO = "Coordenadas de la estación DGA.";
const CANAL = "Canal en OpenStreetMap; el informe no dice en qué punto del canal se tomó la muestra.";
// Dos estaciones que no están en la lista de emergency_data.json. Coordenadas: IDE SMA, "Estaciones de calidad de aguas química - DGA".
const EXTRA: Record<string, Punto> = {
  "05721018": [-70.32896, -33.3444],
  "05735002": [-70.66878, -33.17052],
};
// Los nombres sin código se llevan a la estación que nombran.
const POR_NOMBRE: [RegExp, string][] = [
  [/^rio san francisco antes (de )?(estero )?yerba loca$/, "05721002"],
  // El informe 391/26 aclara "antes junta estero Yerba Loca"; el 397/26 da ese código al punto "FRA NSCA OBS".
  [/^rio san francisco en fra nsca obs\.?$/, "05721002"],
  [/^estero yerba loca antes (de )?junta (rio )?san francisco$/, "05721001"],
  [/^rio molina antes (de )?junta (rio )?san francisco$/, "05720001"],
  [/^rio mapocho en los almendros$/, "05722002"],
];
const CANALES: [RegExp, Ubicacion][] = [
  [/^las mercedes$/, { id: "canal-mercedes", nombre: "Canal Las Mercedes", punto: [-70.8826, -33.5375], nota: CANAL }],
  [/^esperanza alto$/, { id: "canal-esperanza", nombre: "Canal Esperanza Alto", punto: [-70.9182, -33.5699], nota: CANAL }],
  [/^tuc castillo y santa cruz$/, { id: "canal-castillo", nombre: "Canales Castillo y Santa Cruz", punto: [-70.8737, -33.6131], nota: CANAL }],
];

/** La DGA escribe un mismo lugar de varias formas: "Confluencia/ La Disputada", "Confluencia estero La Disputada…". */
function claveLugar(station: string): string {
  const nombre = plain(station).replace(/[^a-z0-9]+/g, " ").trim();
  return /^confluencia (estero )?la disputada\b/.test(nombre) ? "confluencia la disputada" : nombre;
}

type Estaciones = EmergencyData["affected_areas"]["dga_monitoring_stations"];

/** Ubica una muestra solo si su código o su nombre calzan con un lugar conocido; si no, null. */
export function ubicar(sample: LabSample, estaciones: Estaciones): Ubicacion | null {
  const nombre = plain(sample.station);
  const canal = CANALES.find(([pattern]) => pattern.test(nombre));
  if (canal) return canal[1];
  const codigo = sample.station_code?.split("-")[0] ?? POR_NOMBRE.find(([pattern]) => pattern.test(nombre))?.[1];
  if (!codigo) return null;
  const estacion = estaciones.find((item) => item.cod_bna === codigo);
  const punto: Punto | undefined = estacion ? [estacion.lon, estacion.lat] : EXTRA[codigo];
  return punto ? { id: codigo, nombre: estacion?.name ?? sample.station, punto, nota: REGISTRO } : null;
}

export interface MuestraEnMapa { ubicacion: Ubicacion; sample: LabSample; lectura: Lectura; dias: number; historial: { fecha: string; lectura: Lectura }[] }
export interface MuestraSinLugar { sample: LabSample; lectura: Lectura }

const DIA = 86_400_000;
export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / DIA);
export const sumarDias = (fecha: string, dias: number) => new Date(Date.parse(fecha) + dias * DIA).toISOString().slice(0, 10);

/** Última muestra de cada lugar hasta `fecha`, con el parámetro elegido. */
export function muestrasAl(samples: LabSample[], estaciones: Estaciones, key: Parametro, fecha: string) {
  const lugares = new Map<string, MuestraEnMapa>();
  const sinLugar = new Map<string, MuestraSinLugar>();
  const orden = samples.filter((s) => s.sample_date <= fecha).sort((a, b) => sampleSortKey(a).localeCompare(sampleSortKey(b)));
  for (const sample of orden) {
    const lectura = leerParametro(sample, key);
    if (!lectura) continue;
    const ubicacion = ubicar(sample, estaciones);
    if (!ubicacion) {
      sinLugar.set(claveLugar(sample.station), { sample, lectura });
      continue;
    }
    // Hay informes que repiten la misma muestra (412/26 y 412-A/26).
    const previo = (lugares.get(ubicacion.id)?.historial ?? []).filter((item) => item.fecha !== sample.sample_date);
    lugares.set(ubicacion.id, {
      ubicacion, sample, lectura, dias: diasEntre(sample.sample_date, fecha),
      historial: [...previo, { fecha: sample.sample_date, lectura }],
    });
  }
  return {
    enMapa: [...lugares.values()],
    sinLugar: [...sinLugar.values()].sort((a, b) => sampleSortKey(b.sample).localeCompare(sampleSortKey(a.sample))),
  };
}

export type Tema = "origen" | "agua" | "riego" | "fauna" | "costa";
export const TEMAS: Record<Tema, string> = {
  origen: "Origen", agua: "Agua potable", riego: "Riego", fauna: "Fauna", costa: "Costa",
};

export interface Lugar {
  id: string;
  nombre: string;
  tema: Tema;
  punto: Punto;
  zoom: number;
  /** Aviso cuando el punto no es exacto. */
  aproximado?: string;
  hechos: { texto: string; fecha: string | null; fuente: string; host: string }[];
}

/** Lugares de aguas arriba a aguas abajo. Los textos se copian de emergency_data.json. */
export function construirLugares(data: EmergencyData): Lugar[] {
  const m = data.measurements_and_impacts;
  const hechos = [
    ...m.drinking_water.facts, ...m.agriculture.facts, ...m.coastal_ecosystem.facts, ...m.river_water_quality.other_reported_measurements,
  ].map((item) => ({ texto: item.fact, fecha: item.as_of ? formatAsOf(item.as_of) : null, fuente: item.source }));
  const eventos = data.timeline.map((item) => ({ texto: item.event, fecha: formatDateCL(item.date), fuente: item.sources[0] }));

  // Si el JSON cambia y un texto ya no está, el build falla en vez de mostrar un lugar vacío.
  const buscar = (...fragmentos: string[]) =>
    fragmentos.map((fragmento) => {
      const hecho = [...hechos, ...eventos].find((item) => item.texto.includes(fragmento));
      if (!hecho) throw new Error(`mapa.ts: ningún hecho de emergency_data.json contiene "${fragmento}"`);
      return { ...hecho, host: hostFromUrl(hecho.fuente) };
    });

  const { coordinates } = data.affected_areas.origin;
  return [
    { id: "mina", nombre: "Mina Los Bronces", tema: "origen", punto: [coordinates.lon, coordinates.lat], zoom: 12.5, hechos: buscar("quinto y más grave vertimiento", "Sernageomin clausura temporalmente") },
    { id: "tranque", nombre: "Tranque Pérez Caldera", tema: "origen", punto: [-70.3428, -33.2128], zoom: 13.2, hechos: buscar("deterioro en el Tranque Pérez Caldera") },
    { id: "nilhue", nombre: "Puente Ñilhue", tema: "agua", punto: [-70.44353, -33.37211], zoom: 14, hechos: buscar("Puente Ñilhue") },
    { id: "san-enrique", nombre: "Bocatoma San Enrique", tema: "agua", punto: [-70.4803, -33.3635], zoom: 14, aproximado: "Punto aproximado: la ubicación exacta de la bocatoma no está en las fuentes.", hechos: buscar("Manganeso en la bocatoma San Enrique: 0,95", "6 de 8 plantas del sector oriente") },
    { id: "golf", nombre: "Club de Golf Los Leones", tema: "fauna", punto: [-70.593, -33.41167], zoom: 14.5, hechos: buscar("Club de Golf Los Leones reportó muerte") },
    { id: "pelvin", nombre: "Puente Pelvín, Peñaflor", tema: "riego", punto: [-70.90466, -33.61067], zoom: 13, aproximado: "Punto aproximado: la fuente dice “cerca del puente Pelvín”.", hechos: buscar("cerca del puente Pelvín") },
    { id: "confluencia", nombre: "Junta del Mapocho con el Maipo", tema: "riego", punto: [-71.0227, -33.714], zoom: 13, hechos: buscar("confluencia Mapocho-Maipo") },
    { id: "humedal", nombre: "Humedal y desembocadura del Maipo", tema: "costa", punto: [-71.6262, -33.621], zoom: 13.2, hechos: buscar("muestrearon agua y sedimentos del estuario", "no habían confirmado que la contaminación llegara al océano", "GORE Valparaíso muestreó") },
  ];
}

/** Comunas del JSON con el tema que describe su impacto. Los nombres dobles se separan. */
export function construirComunas(data: EmergencyData) {
  return data.affected_areas.communes.flatMap(({ name, impact }) => {
    const tema: Tema = /desembocadura/i.test(impact) ? "costa" : /agua potable/i.test(impact) ? "agua" : "riego";
    return name.split(" / ").map((nombre) => ({ nombre, impacto: impact, tema }));
  });
}
export type ComunaMapa = ReturnType<typeof construirComunas>[number];
