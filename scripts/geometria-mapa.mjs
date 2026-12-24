// Genera src/data/map_geometry.json: trazados y límites del mapa /mapa.
// Uso: node scripts/geometria-mapa.mjs
// Fuentes: OpenStreetMap (ODbL) y División Política Administrativa 2023 (IDE de la SMA).
import { writeFile } from "node:fs/promises";

const OVERPASS = "https://overpass-api.de/api/interpreter";
const COMUNAS = "https://ideserver.sma.gob.cl/arcgis/rest/services/IDE/Limites/MapServer/2/query";
const BOX = "(-33.95,-71.72,-33.05,-70.20)";

// Desde aquí hacia aguas abajo cada cauce recibe agua del estero San Francisco.
const RECIBE = {
  "Río San Francisco": ([lon, lat]) => lat <= -33.2295 || (lat <= -33.2225 && lon <= -70.3445), // pie del tranque Pérez Caldera
  "Río Mapocho": () => true,
  "Río Maipo": ([lon]) => lon <= -71.0225, // junta con el Mapocho
};
const AFLUENTES = ["Estero Yerba Loca", "Río Molina", "Estero El Arrayán"];
const CANALES = ["Canal Las Mercedes", "Canal Esperanza Alto", "Canal Castillo", "Canal Santa Cruz"];
const TRANQUE = 474884772;
const HUMEDAL = 895696753;

async function post(url, params) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "User-Agent": "geometria-mapa/1.0" },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(55_000),
  });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response.json();
}

/** Douglas-Peucker; la tolerancia va en grados. */
function simplify(points, tolerance) {
  if (points.length < 3) return points;
  const [ax, ay] = points[0];
  const [bx, by] = points.at(-1);
  const length = Math.hypot(bx - ax, by - ay);
  let far = 0;
  let index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = points[i];
    const d = length === 0 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length;
    if (d > far) [far, index] = [d, i];
  }
  if (far <= tolerance) return [points[0], points.at(-1)];
  return [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)];
}

const round = (points) => points.map((p) => p.map((n) => Number(n.toFixed(5))));
const feature = (properties, type, coordinates) => ({ type: "Feature", properties, geometry: { type, coordinates } });

/** Corta una línea en tramos seguidos según si cada vértice cumple la condición. */
function split(points, test) {
  const runs = [];
  for (const point of points) {
    const state = test(point);
    const last = runs.at(-1);
    if (last?.state === state) last.points.push(point);
    else {
      last?.points.push(point);
      runs.push({ state, points: [point] });
    }
  }
  return runs.filter((run) => run.points.length > 1);
}

const names = [...Object.keys(RECIBE), ...AFLUENTES, ...CANALES].join("|");
const [osm, limits] = await Promise.all([
  post(OVERPASS, { data: `[out:json][timeout:50];(way["waterway"]["name"~"^(${names})$"]${BOX};way(id:${TRANQUE},${HUMEDAL}););out tags geom;` }),
  post(COMUNAS, {
    where: "CUT_REG='13' OR CUT_COM IN ('05601','05606')", outFields: "COMUNA", returnGeometry: "true",
    outSR: "4326", maxAllowableOffset: "0.0012", geometryPrecision: "4", f: "json",
  }),
]);
if (limits.features?.length !== 54) throw new Error(`Se esperaban 54 comunas y llegaron ${limits.features?.length}`);

const cauces = [];
const canales = [];
const zonas = [];
for (const way of osm.elements) {
  const name = way.tags.name;
  const points = way.geometry.map((p) => [p.lon, p.lat]);
  if (way.id === TRANQUE || way.id === HUMEDAL) {
    zonas.push(feature({ id: way.id === TRANQUE ? "tranque" : "humedal" }, "Polygon", [round(points)]));
  } else if (name in RECIBE) {
    for (const run of split(points, RECIBE[name])) {
      cauces.push(feature({ nombre: name, recibe: run.state }, "LineString", round(simplify(run.points, 0.0001))));
    }
  } else {
    (AFLUENTES.includes(name) ? cauces : canales).push(
      feature({ nombre: name, ...(AFLUENTES.includes(name) && { recibe: false }) }, "LineString", round(simplify(points, 0.0001))),
    );
  }
}
if (zonas.length !== 2) throw new Error("Falta el tranque o el humedal en OpenStreetMap");

const comunas = limits.features.map(({ attributes, geometry }) =>
  feature({ nombre: attributes.COMUNA }, "MultiPolygon", geometry.rings.map((ring) => [ring])),
);

const collection = (features) => ({ type: "FeatureCollection", features });
await writeFile(
  new URL("../src/data/map_geometry.json", import.meta.url),
  `${JSON.stringify({
    description: "Geometría del mapa /mapa. No viene en emergency_data.json. 'recibe' marca los tramos aguas abajo del tranque Pérez Caldera; no es una medición.",
    sources: [
      { name: "© OpenStreetMap (ODbL)", url: "https://www.openstreetmap.org/copyright" },
      { name: "División Política Administrativa 2023, IDE SMA", url: "https://ideserver.sma.gob.cl/arcgis/rest/services/IDE/Limites/MapServer/2" },
    ],
    retrieved: new Date().toISOString().slice(0, 10),
    cauces: collection(cauces), canales: collection(canales), zonas: collection(zonas), comunas: collection(comunas),
  })}\n`,
);
console.log({ cauces: cauces.length, canales: canales.length, zonas: zonas.length, comunas: comunas.length });
