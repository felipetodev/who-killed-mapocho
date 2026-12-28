import type { EmergencyData, LabSample } from "./types";
import { formatDateCL } from "./format";
import { parseLabValue, sampleSortKey } from "./lab";
import { locate } from "./map";
import geometry from "../data/river_geometry.json";

export interface Station {
  id: string;
  name: string;
  commune: string;
  types: string;
  status: string;
  course: number | null;
  x: number;
  y: number;
}
export interface Course {
  id: string;
  name: string;
  role: string;
  lines: string[];
  label: { x: number; y: number; align: string } | null;
  sample: {
    station: string;
    when: string;
    report: string;
    pdf: string;
    values: { label: string; value: string }[];
  } | null;
}
export interface Commune {
  name: string;
  impact: string;
}

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function riverIn(text: string): string | null {
  const match = plain(text).match(
    /\b(?:rt?io|estero|canal)\s+(?:del?\s+)?(san francisco|mapocho|maipo|[a-z]\S*)/,
  );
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
      return {
        label,
        value:
          parsed.value === null ? parsed.display : `${parsed.display}${unit}`,
      };
    }),
  };
}

function buildRiver(data: EmergencyData) {
  const { watercourses, communes, dga_monitoring_stations, origin } =
    data.affected_areas;
  const keys = watercourses.map((course) =>
    plain(course.name).startsWith("canal") ? null : riverIn(course.name),
  );
  const samples = [
    ...data.measurements_and_impacts.river_water_quality.samples,
  ].sort((a, b) => sampleSortKey(b).localeCompare(sampleSortKey(a)));

  const sampleRiver = (sample: LabSample) =>
    riverIn(sample.station) ??
    riverIn(locate(sample, dga_monitoring_stations)?.name ?? "");

  const byCode = Map.groupBy(
    dga_monitoring_stations,
    (station) => station.cod_bna,
  );
  const places = [...byCode.values()].map((rows) => ({
    ...rows[0],
    types: [...new Set(rows.map((row) => row.type))].join(", "),
  }));
  const all = [...places, origin.coordinates];
  const box = {
    west: Math.min(...all.map((p) => p.lon)) - 0.03,
    east: Math.max(...all.map((p) => p.lon)) + 0.06,
    south: Math.min(...all.map((p) => p.lat)) - 0.05,
    north: Math.max(...all.map((p) => p.lat)) + 0.03,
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
      lines: (river?.lines ?? []).map((line) =>
        line
          .map(point)
          .map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`)
          .join(" "),
      ),
      label: river
        ? { ...point(river.label.at), align: river.label.align }
        : null,
    };
  };

  const courses: Course[] = watercourses.map((course, i) => {
    const own = keys[i]
      ? samples.filter((sample) => sampleRiver(sample) === keys[i])
      : [];
    return {
      id: String(i),
      name: course.name,
      role: course.role,
      ...trace(keys[i]),
      sample: own[0] ? describe(own[0]) : null,
    };
  });

  const stations: Station[] = places.map((place) => {
    const course = keys.indexOf(riverIn(place.name) ?? "");
    return {
      id: place.cod_bna,
      name: place.name,
      commune: place.commune.replace(/^Comuna de /, ""),
      types: place.types,
      status: place.status_in_registry,
      course: course === -1 ? null : course,
      ...at(place),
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

const COMMUNE_POINTS: Record<string, [number, number]> = {
  "Lo Barnechea": [-70.37, -33.35],
  Vitacura: [-70.57, -33.385],
  "Las Condes": [-70.6, -33.405],
  Pudahuel: [-70.8, -33.44],
  Maipú: [-70.81, -33.51],
  "Padre Hurtado": [-70.84, -33.57],
  Peñaflor: [-70.9, -33.62],
  Talagante: [-70.94, -33.66],
  "El Monte": [-70.99, -33.69],
  "San Antonio / Santo Domingo": [-71.62, -33.62],
};
const SANTIAGO: [number, number] = [-70.65, -33.44];

export interface Stop {
  name: string;
  impact: string;
  t: number;
  x: number;
  y: number;
  course: string;
  stations: string[];
}
export interface Reach {
  id: string;
  name: string;
  role: string;
  sample: Course["sample"];
  start: number;
  end: number;
  stations: string[];
}
export interface Step {
  id: string;
  kind: "origin" | "course" | "commune";
  name: string;
  text: string;
  t: number;
  x: number;
  y: number;
  course: string | null;
}
export interface Route {
  points: string;
  context: string[];
  reaches: Omit<Reach, "role" | "start" | "end">[];
  communes: Omit<Stop, "impact" | "course">[];
  steps: Omit<Step, "x" | "y">[];
  canals: { name: string; role: string } | null;
  stations: Station[];
  origin: { shortName: string; x: number; y: number };
  santiago: { x: number; y: number };
  ratio: number;
}

export function buildRoute(data: EmergencyData): Route {
  const base = buildRiver(data);
  const { dga_monitoring_stations, origin } = data.affected_areas;

  const all = [...dga_monitoring_stations, origin.coordinates];
  const box = {
    west: Math.min(...all.map((p) => p.lon)) - 0.03,
    east: Math.max(...all.map((p) => p.lon)) + 0.06,
    south: Math.min(...all.map((p) => p.lat)) - 0.05,
    north: Math.max(...all.map((p) => p.lat)) + 0.03,
  };
  const at = ([lon, lat]: [number, number]) => ({
    x: ((lon - box.west) / (box.east - box.west)) * 100,
    y: ((box.north - lat) / (box.north - box.south)) * 100,
  });
  const { ratio } = base;
  type P = { x: number; y: number };
  const dist = (a: P, b: P) => Math.hypot((a.x - b.x) * ratio, a.y - b.y);
  const parse = (line: string): P[] =>
    line.split(" ").map((pair) => {
      const [x, y] = pair.split(",").map(Number);
      return { x, y };
    });
  const text = (line: P[]) =>
    line.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");

  const path: (P & { course: string })[] = [];
  const context: string[] = [];
  for (const course of base.courses.filter((item) => item.lines.length > 0)) {
    const lines = course.lines.map(parse);
    const end = path.at(-1);
    let best = { l: 0, i: 0, d: Infinity };
    if (end)
      lines.forEach((line, l) =>
        line.forEach((p, i) => {
          const d = dist(p, end);
          if (d < best.d) best = { l, i, d };
        }),
      );
    lines.forEach((line, l) => {
      if (l !== best.l) return void context.push(text(line));
      if (best.i > 0) context.push(text(line.slice(0, best.i + 1)));
      path.push(
        ...line.slice(best.i).map((p) => ({ ...p, course: course.id })),
      );
    });
  }
  const cumulative = [0];
  for (let i = 1; i < path.length; i++)
    cumulative.push(cumulative[i - 1] + dist(path[i - 1], path[i]));
  const total = cumulative.at(-1)!;
  const ts = cumulative.map((d) => d / total);

  const projectOnPath = (p: P) => {
    let best = { d: Infinity, t: 0, x: 0, y: 0, course: path[0].course };
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const ax = a.x * ratio,
        bx = b.x * ratio,
        px = p.x * ratio;
      const len = (bx - ax) ** 2 + (b.y - a.y) ** 2;
      const k =
        len === 0
          ? 0
          : Math.max(
              0,
              Math.min(
                1,
                ((px - ax) * (bx - ax) + (p.y - a.y) * (b.y - a.y)) / len,
              ),
            );
      const q = { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
      const d = dist(p, q);
      if (d < best.d)
        best = {
          d,
          t: ts[i - 1] + (ts[i] - ts[i - 1]) * k,
          ...q,
          course: b.course,
        };
    }
    return best;
  };

  const communes: Stop[] = base.communes
    .filter((commune) => COMMUNE_POINTS[commune.name])
    .map((commune) => {
      const { t, x, y, course } = projectOnPath(
        at(COMMUNE_POINTS[commune.name]),
      );
      const names = commune.name.split(" / ");
      return {
        ...commune,
        t,
        x,
        y,
        course,
        stations: base.stations
          .filter((station) => names.includes(station.commune))
          .map((station) => station.id),
      };
    })
    .sort((a, b) => a.t - b.t);

  const reaches: Reach[] = base.courses
    .filter((course) => path.some((p) => p.course === course.id))
    .map((course) => ({
      id: course.id,
      name: course.name,
      role: course.role,
      sample: course.sample,
      start: ts[path.findIndex((p) => p.course === course.id)],
      end: ts[path.findLastIndex((p) => p.course === course.id)],
      stations: base.stations
        .filter((station) => String(station.course) === course.id)
        .map((station) => station.id),
    }));

  const o = { x: base.origin.x, y: base.origin.y };
  const shortName = origin.site.split(" - ")[0];
  const steps: Step[] = [
    {
      id: "origin",
      kind: "origin" as const,
      name: shortName,
      text: `${origin.site}. ${origin.commune}, ${origin.region}.`,
      t: 0,
      ...o,
      course: null,
    },
    ...reaches.map((reach) => {
      const t =
        reach.start === 0
          ? (communes.find((c) => c.course === reach.id)?.t ?? reach.end) / 2
          : reach.start;
      const i = Math.max(
        1,
        ts.findIndex((value) => value >= t),
      );
      const k = (t - ts[i - 1]) / (ts[i] - ts[i - 1] || 1);
      return {
        id: `course-${reach.id}`,
        kind: "course" as const,
        name: reach.name,
        text: reach.role,
        t,
        x: path[i - 1].x + (path[i].x - path[i - 1].x) * k,
        y: path[i - 1].y + (path[i].y - path[i - 1].y) * k,
        course: reach.id,
      };
    }),
    ...communes.map((c) => ({
      id: c.name,
      kind: "commune" as const,
      name: c.name,
      text: c.impact,
      t: c.t,
      x: c.x,
      y: c.y,
      course: c.course,
    })),
  ].sort((a, b) => a.t - b.t);

  const round = (n: number, decimals: number) => Number(n.toFixed(decimals));
  const position = (p: P) => ({ x: round(p.x, 2), y: round(p.y, 2) });
  const canals =
    base.courses.find((course) => course.lines.length === 0) ?? null;

  return {
    points: path
      .map((p, i) => [round(p.x, 2), round(p.y, 2), round(ts[i], 4)].join(","))
      .join(" "),
    context,
    reaches: reaches.map(({ role, start, end, ...reach }) => reach),
    communes: communes.map(({ impact, course, ...commune }) => ({
      ...commune,
      t: round(commune.t, 4),
      ...position(commune),
    })),
    steps: steps.map(({ x, y, ...step }) => ({ ...step, t: round(step.t, 4) })),
    canals: canals && { name: canals.name, role: canals.role },
    stations: base.stations.map((station) => ({
      ...station,
      ...position(station),
    })),
    origin: { shortName, ...position(o) },
    santiago: position(at(SANTIAGO)),
    ratio,
  };
}
