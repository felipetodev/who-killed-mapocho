// Lectura en vivo de las dos fuentes oficiales que cambian durante el día.
// Ninguna permite leerla desde el navegador (sin CORS), así que las lee el servidor.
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

export interface EnVivo {
  consultado: string;
  /** null cuando la fuente no respondió o cambió de formato. */
  gobierno: { actualizado: string; estados: Estado[] } | null;
  laboratorio: { generado: string; muestras: LabSample[] } | null;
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
export function parseReporte(html: string): EnVivo["gobierno"] {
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

interface Informe {
  numero: string;
  tipoMuestra: string;
  procedencia: string;
  fechaEmision: string;
  estaciones: { nombre: string; corto?: string; codigo?: string | null; fecha: string; hora: string }[];
  parametros: { clave: string; valores: (string | null)[] }[];
}

const iso = (date: string) => date.split("-").reverse().join("-");

/** Pasa los informes de la DGA al mismo esquema de emergency_data.json. */
export function parseLaboratorio(raw: unknown): EnVivo["laboratorio"] {
  const { generado, informes } = raw as { generado?: string; informes?: Informe[] };
  if (!Array.isArray(informes)) return null;
  const muestras = informes.flatMap((informe) => {
    const valores = new Map(informe.parametros.map((p) => [p.clave, p.valores]));
    return informe.estaciones.map((estacion, i): LabSample => {
      const campos = Object.fromEntries(
        Object.entries(CLAVES).map(([campo, clave]) => [campo, valores.get(clave)?.[i] || null]),
      ) as Record<LabNumericField, string | null>;
      return {
        report: informe.numero,
        report_type: informe.tipoMuestra,
        report_origin: informe.procedencia,
        sample_date: iso(estacion.fecha),
        sample_time: estacion.hora,
        station: estacion.corto || estacion.nombre,
        station_code: estacion.codigo || null,
        ...campos,
        report_issued: iso(informe.fechaEmision),
        pdf_url: `${LAB_PDF}${encodeURIComponent(`Informe de ensayo ${informe.numero.replace("/", "-")}.pdf`)}`,
      };
    });
  });
  return { generado: generado ?? "", muestras: muestras.filter((m) => m.sample_date >= DESDE) };
}

async function leer<T>(url: string, parse: (response: Response) => Promise<T>): Promise<T | null> {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ObservatorioMapocho)" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await parse(response);
  } catch (error) {
    console.error(`No se pudo leer ${url}`, error);
    return null;
  }
}

export async function leerEnVivo(): Promise<EnVivo> {
  const [gobierno, laboratorio] = await Promise.all([
    leer(REPORTE_URL, async (response) => parseReporte(await response.text())),
    leer(LAB_URL, async (response) => parseLaboratorio(await response.json())),
  ]);
  return { consultado: new Date().toISOString(), gobierno, laboratorio };
}
