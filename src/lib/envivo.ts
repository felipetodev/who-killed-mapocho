// Lectura de las dos fuentes oficiales que cambian durante el día. Ninguna permite leerla desde el navegador (sin CORS).
// - Laboratorio DGA: la lee el servidor, en /api/en-vivo.json.
// - Reporte Mapocho: gob.cl no admite consultas desde Vercel (Cloudflare pide verificación),
//   así que se lee con `npm run estado` y queda guardado en src/data/estado_dia.json.
import type { LabNumericField, LabSample } from "./types";

export const REPORTE_URL = "https://www.gob.cl/reportemapocho/";
export const LAB_URL = "https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/api/datos/informes.json";
const LAB_PDF = "https://sniaqa.mop.gob.cl/informes-laboratorio-ambiental/api/informes/";
/** Primer derrame: las muestras anteriores no son de esta emergencia. */
const DESDE = "2026-11-25";

export interface Estado {
  titulo: string;
  valor: string;
  detalle: string;
  fuente: string;
}

export interface Reporte {
  /** Cuándo se leyó la página. */
  consultado: string;
  /** Fecha que declara la propia página. */
  actualizado: string;
  estados: Estado[];
}

export interface Laboratorio { generado: string; muestras: LabSample[] }

export interface EnVivo {
  consultado: string;
  /** Por qué falló la lectura; null si respondió bien. */
  error: string | null;
  /** null cuando la fuente no respondió o cambió de formato. */
  laboratorio: Laboratorio | null;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function text(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => {
      if (name) return ENTITIES[name] ?? all;
      const code = dec ? Number(dec) : Number.parseInt(hex, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Lee la lista "Estado del día" del Reporte Mapocho. */
export function parseReporte(html: string): Omit<Reporte, "consultado"> | null {
  const pick = (block: string, pattern: RegExp) => text(block.match(pattern)?.[1] ?? "");
  const estados = [...html.matchAll(/<li class=['"]est['"]>([\s\S]*?)<\/li>/g)]
    .map(([, block]) => ({
      titulo: pick(block, /class=['"]et['"]>([\s\S]*?)<\/div>/),
      valor: pick(block, /class=['"]eh['"]>([\s\S]*?)<\/div>/).replace(/(\d)(mg\/L)/, "$1 $2"),
      detalle: pick(block, /<p>([\s\S]*?)<\/p>/),
      fuente: pick(block, /<small>([\s\S]*?)<\/small>/).replace(/^Fuente:\s*/, ""),
    }))
    .filter((estado) => estado.titulo && estado.valor);
  if (estados.length === 0) return null;
  return { actualizado: text(html.match(/Actualizado:([^<]*)</)?.[1] ?? ""), estados };
}

const CLAVES: Record<LabNumericField, string> = {
  ph: "ph",
  conductivity_uS_cm: "conductividad",
  sulfate_mg_l: "SO4-2",
  manganese_mg_l: "Mn",
  copper_mg_l: "Cu",
  iron_mg_l: "Fe",
  arsenic_mg_l: "As",
  cadmium_mg_l: "Cd",
  zinc_mg_l: "Zn",
  aluminum_mg_l: "Al",
};

// La DGA puede cambiar el formato sin aviso: nada de esto se da por hecho.
interface Informe {
  numero?: unknown;
  tipoMuestra?: unknown;
  procedencia?: unknown;
  fechaEmision?: unknown;
  estaciones?: unknown;
  parametros?: unknown;
}
interface Estacion { nombre?: unknown; corto?: unknown; codigo?: unknown; fecha?: unknown; hora?: unknown }

const lista = <T>(value: unknown): T[] => (Array.isArray(value) ? value.filter((item) => item && typeof item === "object") : []);
const cadena = (value: unknown): string => (typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "");
/** De DD-MM-AAAA a AAAA-MM-DD; vacío si no es una fecha. */
const iso = (value: unknown) => {
  const fecha = cadena(value).match(/^(\d{2})-(\d{2})-(\d{4})$/);
  return fecha ? `${fecha[3]}-${fecha[2]}-${fecha[1]}` : "";
};

/**
 * Pasa los informes de la DGA al mismo esquema de emergency_data.json. Omite lo que venga
 * sin número, lugar o fecha, y devuelve null si no queda ninguna muestra.
 */
export function parseLaboratorio(raw: unknown): Laboratorio | null {
  const { generado, informes } = (raw ?? {}) as { generado?: unknown; informes?: unknown };
  let omitidas = 0;
  const muestras = lista<Informe>(informes).flatMap((informe) => {
    const numero = cadena(informe.numero);
    const valores = new Map(lista<{ clave?: unknown; valores?: unknown }>(informe.parametros).map((p) => [p.clave, p.valores]));
    const estaciones = Array.isArray(informe.estaciones) ? (informe.estaciones as (Estacion | null)[]) : [];
    return estaciones.flatMap((estacion, i): LabSample[] => {
      const station = cadena(estacion?.corto) || cadena(estacion?.nombre);
      const sample_date = iso(estacion?.fecha);
      if (!numero || !station || !sample_date) {
        omitidas += 1;
        return [];
      }
      const campos = Object.fromEntries(
        Object.entries(CLAVES).map(([campo, clave]) => {
          const columna = valores.get(clave);
          return [campo, (Array.isArray(columna) && cadena(columna[i])) || null];
        }),
      ) as Record<LabNumericField, string | null>;
      return [{
        report: numero,
        report_type: cadena(informe.tipoMuestra),
        report_origin: cadena(informe.procedencia),
        sample_date,
        sample_time: cadena(estacion?.hora),
        station,
        station_code: cadena(estacion?.codigo) || null,
        ...campos,
        report_issued: iso(informe.fechaEmision),
        pdf_url: `${LAB_PDF}${encodeURIComponent(`Informe de ensayo ${numero.replace("/", "-")}.pdf`)}`,
      }];
    });
  });
  if (omitidas > 0) console.error(`Laboratorio DGA: ${omitidas} muestras omitidas por venir incompletas`);
  const recientes = muestras.filter((m) => m.sample_date >= DESDE);
  return recientes.length > 0 ? { generado: cadena(generado), muestras: recientes } : null;
}

type Lectura<T> = { datos: T; error: null } | { datos: null; error: string };

async function leer<T>(url: string, parse: (response: Response) => Promise<T | null>): Promise<Lectura<T>> {
  let error: string;
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; lector-datos-abiertos/1.0)" },
      signal: AbortSignal.timeout(8_000),
    });
    if (response.ok) {
      const datos = await parse(response);
      if (datos !== null) return { datos, error: null };
      error = "respondió con un formato distinto";
    } else {
      // Cloudflare marca así las respuestas en que pide verificar que no es un robot.
      const filtro = response.headers.get("cf-mitigated");
      error = `HTTP ${response.status}${filtro ? ` (Cloudflare: ${filtro})` : ""}`;
    }
  } catch (causa) {
    error = causa instanceof Error && causa.name === "TimeoutError" ? "no respondió en 8 segundos" : "no se pudo conectar o leer";
    console.error(causa);
  }
  console.error(`${url}: ${error}`);
  return { datos: null, error };
}

export const leerReporte = () => leer(REPORTE_URL, async (response) => parseReporte(await response.text()));

export async function leerEnVivo(): Promise<EnVivo> {
  const { datos, error } = await leer(LAB_URL, async (response) => parseLaboratorio(await response.json()));
  return { consultado: new Date().toISOString(), error, laboratorio: datos };
}
