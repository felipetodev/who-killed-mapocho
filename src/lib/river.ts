import type { EmergencyData, LabSample } from "./types";
import { formatDateCL } from "./format";
import { parseLabValue, sampleSortKey } from "./lab";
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
      ? samples.filter((sample) => riverIn(sample.station) === keys[i])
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

const ANCLAS: Record<string, [number, number]> = {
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

export interface Parada {
  name: string;
  impact: string;
  t: number;
  x: number;
  y: number;
  cauce: string;
  estaciones: string[];
}
export interface Tramo {
  id: string;
  name: string;
  role: string;
  sample: Course["sample"];
  desde: number;
  hasta: number;
  estaciones: string[];
}
export interface Paso {
  id: string;
  tipo: "origen" | "cauce" | "comuna";
  nombre: string;
  texto: string;
  t: number;
  x: number;
  y: number;
  cauce: string | null;
}
export interface Ruta {
  puntos: string;
  contexto: string[];
  tramos: Omit<Tramo, "role" | "desde" | "hasta">[];
  comunas: Omit<Parada, "impact" | "cauce">[];
  pasos: Omit<Paso, "x" | "y">[];
  canales: { name: string; role: string } | null;
  estaciones: Station[];
  origen: { corto: string; x: number; y: number };
  santiago: { x: number; y: number };
  ratio: number;
}

export function buildRuta(data: EmergencyData): Ruta {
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
    line.split(" ").map((par) => {
      const [x, y] = par.split(",").map(Number);
      return { x, y };
    });
  const text = (line: P[]) =>
    line.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(" ");

  const camino: (P & { cauce: string })[] = [];
  const contexto: string[] = [];
  for (const course of base.courses.filter((item) => item.lines.length > 0)) {
    const lines = course.lines.map(parse);
    const fin = camino.at(-1);
    let best = { l: 0, i: 0, d: Infinity };
    if (fin)
      lines.forEach((line, l) =>
        line.forEach((p, i) => {
          const d = dist(p, fin);
          if (d < best.d) best = { l, i, d };
        }),
      );
    lines.forEach((line, l) => {
      if (l !== best.l) return void contexto.push(text(line));
      if (best.i > 0) contexto.push(text(line.slice(0, best.i + 1)));
      camino.push(
        ...line.slice(best.i).map((p) => ({ ...p, cauce: course.id })),
      );
    });
  }
  const acumulado = [0];
  for (let i = 1; i < camino.length; i++)
    acumulado.push(acumulado[i - 1] + dist(camino[i - 1], camino[i]));
  const total = acumulado.at(-1)!;
  const ts = acumulado.map((d) => d / total);

  const proyectar = (p: P) => {
    let best = { d: Infinity, t: 0, x: 0, y: 0, cauce: camino[0].cauce };
    for (let i = 1; i < camino.length; i++) {
      const a = camino[i - 1],
        b = camino[i];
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
          cauce: b.cauce,
        };
    }
    return best;
  };

  const comunas: Parada[] = base.communes
    .filter((commune) => ANCLAS[commune.name])
    .map((commune) => {
      const { t, x, y, cauce } = proyectar(at(ANCLAS[commune.name]));
      const names = commune.name.split(" / ");
      return {
        ...commune,
        t,
        x,
        y,
        cauce,
        estaciones: base.stations
          .filter((station) => names.includes(station.commune))
          .map((station) => station.id),
      };
    })
    .sort((a, b) => a.t - b.t);

  const tramos: Tramo[] = base.courses
    .filter((course) => camino.some((p) => p.cauce === course.id))
    .map((course) => ({
      id: course.id,
      name: course.name,
      role: course.role,
      sample: course.sample,
      desde: ts[camino.findIndex((p) => p.cauce === course.id)],
      hasta: ts[camino.findLastIndex((p) => p.cauce === course.id)],
      estaciones: base.stations
        .filter((station) => String(station.course) === course.id)
        .map((station) => station.id),
    }));

  const o = { x: base.origin.x, y: base.origin.y };
  const corto = origin.site.split(" - ")[0];
  const pasos: Paso[] = [
    {
      id: "origen",
      tipo: "origen" as const,
      nombre: corto,
      texto: `${origin.site}. ${origin.commune}, ${origin.region}.`,
      t: 0,
      ...o,
      cauce: null,
    },
    ...tramos.map((tramo) => {
      const t =
        tramo.desde === 0
          ? (comunas.find((c) => c.cauce === tramo.id)?.t ?? tramo.hasta) / 2
          : tramo.desde;
      const i = Math.max(
        1,
        ts.findIndex((value) => value >= t),
      );
      const k = (t - ts[i - 1]) / (ts[i] - ts[i - 1] || 1);
      return {
        id: `cauce-${tramo.id}`,
        tipo: "cauce" as const,
        nombre: tramo.name,
        texto: tramo.role,
        t,
        x: camino[i - 1].x + (camino[i].x - camino[i - 1].x) * k,
        y: camino[i - 1].y + (camino[i].y - camino[i - 1].y) * k,
        cauce: tramo.id,
      };
    }),
    ...comunas.map((c) => ({
      id: c.name,
      tipo: "comuna" as const,
      nombre: c.name,
      texto: c.impact,
      t: c.t,
      x: c.x,
      y: c.y,
      cauce: c.cauce,
    })),
  ].sort((a, b) => a.t - b.t);

  const corta = (n: number, decimales: number) => Number(n.toFixed(decimales));
  const posicion = (p: P) => ({ x: corta(p.x, 2), y: corta(p.y, 2) });
  const canales =
    base.courses.find((course) => course.lines.length === 0) ?? null;

  return {
    puntos: camino
      .map((p, i) => [corta(p.x, 2), corta(p.y, 2), corta(ts[i], 4)].join(","))
      .join(" "),
    contexto,
    tramos: tramos.map(({ role, desde, hasta, ...tramo }) => tramo),
    comunas: comunas.map(({ impact, cauce, ...comuna }) => ({
      ...comuna,
      t: corta(comuna.t, 4),
      ...posicion(comuna),
    })),
    pasos: pasos.map(({ x, y, ...paso }) => ({ ...paso, t: corta(paso.t, 4) })),
    canales: canales && { name: canales.name, role: canales.role },
    estaciones: base.stations.map((station) => ({
      ...station,
      ...posicion(station),
    })),
    origen: { corto, ...posicion(o) },
    santiago: posicion(at(SANTIAGO)),
    ratio,
  };
}
