// Datos del gráfico de /laboratorio: cada muestra comparada con la norma de riego.
import type { EmergencyData, LabNumericField, LabSample } from "./types";
import { parseLabValue, sampleSortKey } from "./lab";
import { PARAMETROS, PH_MAX, PH_MIN, ubicar } from "./mapa";

export type Clave = Extract<LabNumericField, "ph" | "manganese_mg_l" | "copper_mg_l" | "aluminum_mg_l" | "iron_mg_l" | "zinc_mg_l" | "sulfate_mg_l">;
const delMapa = (key: Clave) => PARAMETROS.find((p) => p.key === key)!.limite;
/** Límites para riego de la NCh1333. El zinc no está en el mapa; su límite sale de la misma Tabla 1. */
export const PARAMS: { key: Clave; label: string; frase: string; limite: number | null }[] = [
  { key: "ph", label: "pH", frase: "pH", limite: null },
  { key: "manganese_mg_l", label: "Manganeso", frase: "manganeso", limite: delMapa("manganese_mg_l") },
  { key: "copper_mg_l", label: "Cobre", frase: "cobre", limite: delMapa("copper_mg_l") },
  { key: "aluminum_mg_l", label: "Aluminio", frase: "aluminio", limite: delMapa("aluminum_mg_l") },
  { key: "iron_mg_l", label: "Hierro", frase: "hierro", limite: delMapa("iron_mg_l") },
  { key: "zinc_mg_l", label: "Zinc", frase: "zinc", limite: 2 },
  { key: "sulfate_mg_l", label: "Sulfatos", frase: "sulfatos", limite: delMapa("sulfate_mg_l") },
];
export const param = (key: Clave) => PARAMS.find((p) => p.key === key)!;

export interface Valor {
  num: number;
  /** Texto literal del laboratorio, con unidad. */
  texto: string;
  bajoDeteccion: boolean;
  veces: number | null;
  fuera: boolean;
}
export interface Muestra {
  id: string;
  fecha: string;
  hora: string;
  lugar: string;
  nombre: string;
  literal: string;
  informe: string;
  pdf: string;
  valores: Partial<Record<Clave, Valor>>;
}

// Un mismo lugar aparece escrito de varias formas en los informes: se muestra con un solo nombre.
const NOMBRES: Record<string, string> = {
  disputada: "Confluencia La Disputada",
  "05721002": "Río San Francisco",
  "05721001": "Estero Yerba Loca",
  "05720001": "Río Molina",
  "05722002": "Mapocho en Los Almendros",
  "05730060": "Mapocho tras estero Hualtatas",
  "05722001": "Estero Arrayán en La Montosa",
  "05735002": "Colina en Compuerta Vargas",
  "05721018": "Estero Manzanito",
};

function leer(sample: LabSample, key: Clave): Valor | undefined {
  const { kind, value, display } = parseLabValue(sample[key]);
  if (value === null) return undefined;
  const bajoDeteccion = kind === "below";
  if (key === "ph") return { num: value, texto: display, bajoDeteccion, veces: null, fuera: value < PH_MIN || value > PH_MAX };
  const veces = value / param(key).limite!;
  return { num: value, texto: `${display} mg/L`, bajoDeteccion, veces, fuera: !bajoDeteccion && veces > 1 };
}

export function construirMuestras(data: EmergencyData): Muestra[] {
  const estaciones = data.affected_areas.dga_monitoring_stations;
  const unicas = new Map<string, Muestra>();
  const orden = [...data.measurements_and_impacts.river_water_quality.samples].sort((a, b) => sampleSortKey(a).localeCompare(sampleSortKey(b)));
  for (const s of orden) {
    const lugar = /^confluencia\W+(estero )?la disputada/i.test(s.station) ? "disputada" : ubicar(s, estaciones)?.id ?? s.station;
    const id = `${lugar}|${s.sample_date}|${s.sample_time}`;
    const valores = Object.fromEntries(PARAMS.flatMap(({ key }) => { const v = leer(s, key); return v ? [[key, v]] : []; })) as Muestra["valores"];
    // Hay informes que repiten la misma muestra (412/26 y 412-A/26): queda el que trae más valores.
    const previa = unicas.get(id);
    if (previa && Object.keys(previa.valores).length >= Object.keys(valores).length) continue;
    unicas.set(id, {
      id, fecha: s.sample_date, hora: s.sample_time, lugar, nombre: NOMBRES[lugar] ?? s.station, literal: s.station,
      informe: s.report, pdf: s.pdf_url, valores,
    });
  }
  return [...unicas.values()];
}

/** Fecha del quinto vertimiento, solo mientras no haya muestras de ese día o posteriores. */
export function vertimientoSinInformes(data: EmergencyData, muestras: Muestra[]): string | null {
  const fecha = data.timeline.find((item) => item.event.includes("quinto y más grave vertimiento"))?.date.slice(0, 10);
  return fecha && muestras.every((m) => m.fecha < fecha) ? fecha : null;
}

const uno = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });
const cero = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });
const tres = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 3 });
export const cifra = (veces: number) => (veces < 10 ? uno : cero).format(veces);
export const numero = (n: number) => tres.format(n);

export function comparar(key: Clave, v: Valor): string {
  if (key === "ph") return !v.fuera ? "Dentro del rango de riego" : v.num < PH_MIN ? "Más ácido que el rango de riego" : "Más alcalino que el rango de riego";
  if (v.bajoDeteccion) return "Bajo el límite de detección";
  return v.fuera ? `${cifra(v.veces!)} veces el límite de riego` : "Dentro del límite de riego";
}

// Node y los navegadores abrevian distinto los meses en es-CL.
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"];
export const mesCorto = (fecha: string) => MESES[Number(fecha.slice(5, 7)) - 1];
export const fechaCorta = (fecha: string) => `${Number(fecha.slice(8, 10))} ${mesCorto(fecha)}`;

/** La muestra más grave: mayor concentración, o menor pH. */
export function peor(muestras: Muestra[], key: Clave): Muestra | undefined {
  const gravedad = (m: Muestra) => (key === "ph" ? -1 : 1) * m.valores[key]!.num;
  return muestras.filter((m) => m.valores[key]).reduce<Muestra | undefined>((a, b) => (!a || gravedad(b) > gravedad(a) ? b : a), undefined);
}

/** Escala vertical: lineal para el pH y logarítmica para el resto. Va de 0 (abajo) a 1 (arriba). */
export function escala(muestras: Muestra[], key: Clave) {
  const nums = muestras.flatMap((m) => m.valores[key]?.num ?? []);
  if (key === "ph") {
    const lo = Math.min(PH_MIN, ...nums) - 0.6, hi = Math.max(PH_MAX, ...nums) + 0.4;
    const marcas = Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => Math.ceil(lo) + i);
    return { y: (n: number) => (n - lo) / (hi - lo), marcas };
  }
  const limite = param(key).limite!;
  const lo = Math.log10(Math.min(limite, ...nums) / 1.7), hi = Math.log10(Math.max(limite, ...nums) * 1.7);
  const marcas = Array.from({ length: Math.floor(hi) - Math.ceil(lo) + 1 }, (_, i) => 10 ** (Math.ceil(lo) + i));
  return { y: (n: number) => (Math.log10(n) - lo) / (hi - lo), marcas };
}

/** Eje de fechas real: la distancia entre días es proporcional al tiempo. */
export function ejeFechas(muestras: Muestra[], hasta: string | null) {
  const dias = [...new Set(muestras.map((m) => m.fecha))].sort();
  const inicio = Date.parse(dias[0]), fin = Date.parse(hasta ?? dias.at(-1)!);
  return { dias, x: (fecha: string) => 3 + ((Date.parse(fecha) - inicio) / (fin - inicio || 1)) * 94 };
}
