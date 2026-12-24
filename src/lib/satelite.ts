// Imágenes satelitales públicas, sin clave.
import type { Punto } from "./mapa";

const PC = "https://planetarycomputer.microsoft.com/api";
/** Pie del tranque: una pasada solo sirve si su franja cubre este punto. */
const DERRAME: Punto = [-70.343, -33.21];
const CUENCA = [-71.66, -33.8, -70.2, -33.1];

export interface Pasada {
  fecha: string;
  /** Porcentaje de nubes de la escena que cubre el derrame. */
  nubes: number;
  escenas: { id: string; bbox: [number, number, number, number] }[];
}

interface Item { id: string; bbox: number[]; properties: { datetime: string; "eo:cloud_cover": number } }

async function buscar(filtro: object, signal: AbortSignal): Promise<Item[]> {
  const response = await fetch(`${PC}/stac/v1/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      collections: ["sentinel-2-l2a"], datetime: "2026-11-10T00:00:00Z/..", limit: 500, ...filtro,
      fields: { include: ["id", "bbox", "properties.datetime", "properties.eo:cloud_cover"], exclude: ["assets", "links", "geometry"] },
    }),
    signal,
  });
  if (!response.ok) throw new Error(`Sentinel-2: HTTP ${response.status}`);
  return (await response.json()).features;
}

// El id trae satélite, hora y órbita: S2C_MSIL2A_20261128T143741_R096_T19HCD_…
const pasadaDe = (id: string) => id.split("_").slice(0, 4).join("_");

/** Pasadas de Sentinel-2 desde antes del derrame, de la más antigua a la más nueva. */
export async function buscarPasadas(signal: AbortSignal): Promise<Pasada[]> {
  const [sobreDerrame, cuenca] = await Promise.all([
    buscar({ intersects: { type: "Point", coordinates: DERRAME } }, signal),
    buscar({ bbox: CUENCA }, signal),
  ]);
  return sobreDerrame
    .map((item) => ({
      fecha: item.properties.datetime.slice(0, 10),
      nubes: Math.round(item.properties["eo:cloud_cover"]),
      escenas: cuenca
        .filter((otra) => pasadaDe(otra.id) === pasadaDe(item.id))
        .map(({ id, bbox }) => ({ id, bbox: bbox as [number, number, number, number] })),
    }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Sobre este porcentaje las nubes tapan el cauce. */
export const NUBES_MAX = 40;

export const teselasSentinel = (id: string) =>
  `${PC}/data/v1/item/tiles/WebMercatorQuad/{z}/{x}/{y}@1x?collection=sentinel-2-l2a&item=${id}&assets=visual&asset_bidx=visual%7C1%2C2%2C3&nodata=0`;

const GOES = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GOES-East_ABI_GeoColor/default";
export const teselasGoes = (hora: string) => `${GOES}/${hora}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`;

/** Hora de la última imagen GOES-19 publicada por la NASA (una cada 10 minutos). */
export async function ultimaGoes(signal: AbortSignal): Promise<string> {
  const response = await fetch(`${GOES}/default/GoogleMapsCompatible_Level7/6/38/19.png`, { signal, cache: "no-store" });
  const hora = response.headers.get("layer-time-actual");
  if (!response.ok || !hora) throw new Error(`GOES: HTTP ${response.status}`);
  return hora;
}
