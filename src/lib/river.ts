import type { EmergencyData, LabSample } from "./types";
import { formatDateCL } from "./format";
import { parseLabValue, sampleSortKey } from "./lab";
import geometry from "../data/river_geometry.json";

export interface Station { id: string; name: string; commune: string; types: string; status: string; course: number | null; x: number; y: number }
export interface Course {
  id: string;
  name: string;
  role: string;
  /** Trazado en porcentaje del mapa ("x,y x,y …"), de aguas arriba a aguas abajo. */
  lines: string[];
  label: { x: number; y: number; align: string } | null;
  sample: { station: string; when: string; report: string; pdf: string; values: { label: string; value: string }[] } | null;
}
export interface Commune { name: string; impact: string }

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Primer cauce que nombra el texto: "Estero Yerba Loca antes de Río San Francisco" es Yerba Loca.
// "rtio" es una errata del registro DGA (estación 05748002).
function riverIn(text: string): string | null {
  const match = plain(text).match(/\b(?:rt?io|estero|canal)\s+(?:del?\s+)?(san francisco|mapocho|maipo|[a-z]\S*)/);
  return match ? match[1] : null;
}

const VALUES = [
  ["pH", "ph", ""],
  ["Manganeso", "manganese_mg_l", " mg/L"],
  ["Cobre", "copper_mg_l", " mg/L"],
  ["Hierro", "iron_mg_l", " mg/L"],
  ["Aluminio", "aluminum_mg_l", " mg/L"],
  ["Sulfatos", "sulfate_mg_l", " mg/L"],
] as const;

function describe(sample: LabSample) {
  return {
    station: sample.station,
    when: `${formatDateCL(sample.sample_date)}, ${sample.sample_time} h`,
    report: sample.report,
    pdf: sample.pdf_url,
    values: VALUES.map(([label, key, unit]) => {
      const parsed = parseLabValue(sample[key]);
      return { label, value: parsed.value === null ? parsed.display : `${parsed.display}${unit}` };
    }),
  };
}

export function buildRiver(data: EmergencyData) {
  const { watercourses, communes, dga_monitoring_stations, origin } = data.affected_areas;
  // Los canales se nombran por el río del que derivan, así que no se les asignan sus estaciones.
  const keys = watercourses.map((course) => (/^canal/.test(plain(course.name)) ? null : riverIn(course.name)));
  const samples = [...data.measurements_and_impacts.river_water_quality.samples].sort((a, b) => sampleSortKey(b).localeCompare(sampleSortKey(a)));

  const byCode = Map.groupBy(dga_monitoring_stations, (station) => station.cod_bna);
  const places = [...byCode.values()].map((rows) => ({ ...rows[0], types: [...new Set(rows.map((row) => row.type))].join(", ") }));
  const all = [...places, origin.coordinates];
  const box = {
    west: Math.min(...all.map((p) => p.lon)) - 0.03, east: Math.max(...all.map((p) => p.lon)) + 0.06,
    south: Math.min(...all.map((p) => p.lat)) - 0.05, north: Math.max(...all.map((p) => p.lat)) + 0.03,
  };
  const squeeze = Math.cos((((box.north + box.south) / 2) * Math.PI) / 180);
  const at = (p: { lat: number; lon: number }) => ({
    x: ((p.lon - box.west) / (box.east - box.west)) * 100,
    y: ((box.north - p.lat) / (box.north - box.south)) * 100,
  });

  const trace = (key: string | null) => {
    const river = geometry.rivers.find((item) => riverIn(item.name) === key);
    const point = ([lon, lat]: number[]) => at({ lon, lat });
    return {
      lines: (river?.lines ?? []).map((line) => line.map(point).map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ")),
      label: river ? { ...point(river.label.at), align: river.label.align } : null,
    };
  };

  const courses: Course[] = watercourses.map((course, i) => {
    const own = keys[i] ? samples.filter((sample) => riverIn(sample.station) === keys[i]) : [];
    return { id: String(i), name: course.name, role: course.role, ...trace(keys[i]), sample: own[0] ? describe(own[0]) : null };
  });

  const stations: Station[] = places.map((place) => {
    const course = keys.indexOf(riverIn(place.name) ?? "");
    return {
      id: place.cod_bna, name: place.name, commune: place.commune.replace(/^Comuna de /, ""), types: place.types,
      status: place.status_in_registry, course: course === -1 ? null : course, ...at(place),
    };
  });

  return {
    courses,
    communes: communes as Commune[],
    stations,
    origin: { name: origin.site, ...at(origin.coordinates) },
    ratio: ((box.east - box.west) * squeeze) / (box.north - box.south),
  };
}
