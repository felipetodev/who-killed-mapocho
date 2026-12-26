import type { Point } from "./map";

const PC = "https://planetarycomputer.microsoft.com/api";
const SPILL_POINT: Point = [-70.343, -33.21];
const BASIN = [-71.66, -33.8, -70.2, -33.1];

export interface SatellitePass {
  date: string;
  clouds: number;
  scenes: { id: string; bbox: [number, number, number, number] }[];
}

interface Item {
  id: string;
  bbox: number[];
  properties: { datetime: string; "eo:cloud_cover": number };
}

async function searchScenes(
  query: object,
  signal: AbortSignal,
): Promise<Item[]> {
  const response = await fetch(`${PC}/stac/v1/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      collections: ["sentinel-2-l2a"],
      datetime: "2026-11-10T00:00:00Z/..",
      limit: 500,
      ...query,
      fields: {
        include: [
          "id",
          "bbox",
          "properties.datetime",
          "properties.eo:cloud_cover",
        ],
        exclude: ["assets", "links", "geometry"],
      },
    }),
    signal,
  });
  if (!response.ok) throw new Error(`Sentinel-2: HTTP ${response.status}`);
  return (await response.json()).features;
}

const passId = (id: string) => id.split("_").slice(0, 4).join("_");

export async function fetchPasses(
  signal: AbortSignal,
): Promise<SatellitePass[]> {
  const [overSpill, basin] = await Promise.all([
    searchScenes(
      { intersects: { type: "Point", coordinates: SPILL_POINT } },
      signal,
    ),
    searchScenes({ bbox: BASIN }, signal),
  ]);
  return overSpill
    .map((item) => ({
      date: item.properties.datetime.slice(0, 10),
      clouds: Math.round(item.properties["eo:cloud_cover"]),
      scenes: basin
        .filter((other) => passId(other.id) === passId(item.id))
        .map(({ id, bbox }) => ({
          id,
          bbox: bbox as [number, number, number, number],
        })),
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const MAX_CLOUDS = 40;

export const sentinelTiles = (id: string) =>
  `${PC}/data/v1/item/tiles/WebMercatorQuad/{z}/{x}/{y}@1x?collection=sentinel-2-l2a&item=${id}&assets=visual&asset_bidx=visual%7C1%2C2%2C3&nodata=0`;

const GOES =
  "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GOES-East_ABI_GeoColor/default";
export const goesTiles = (time: string) =>
  `${GOES}/${time}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png`;

export async function latestGoesTime(signal: AbortSignal): Promise<string> {
  const response = await fetch(
    `${GOES}/default/GoogleMapsCompatible_Level7/6/38/19.png`,
    { signal, cache: "no-store" },
  );
  const time = response.headers.get("layer-time-actual");
  if (!response.ok || !time) throw new Error(`GOES: HTTP ${response.status}`);
  return time;
}
