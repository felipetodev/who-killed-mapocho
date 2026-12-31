import type { EmergencyData, LabNumericField, LabSample } from "./types";
import { formatAsOf, formatDateCL, hostFromUrl } from "./format";
import { parseLabValue, sampleSortKey } from "./lab";

export type Point = [lon: number, lat: number];

export const STANDARD_URL =
  "https://ciperchile.cl/pdfs/11-2013/norovirus/NCh1333-1978_Mod-1987.pdf";
export const PARAMETERS = [
  { key: "manganese_mg_l", label: "Manganeso", limit: 0.2 },
  { key: "copper_mg_l", label: "Cobre", limit: 0.2 },
  { key: "aluminum_mg_l", label: "Aluminio", limit: 5 },
  { key: "iron_mg_l", label: "Hierro", limit: 5 },
  { key: "sulfate_mg_l", label: "Sulfatos", limit: 250 },
  { key: "ph", label: "pH", limit: null },
] as const satisfies readonly {
  key: LabNumericField;
  label: string;
  limit: number | null;
}[];
export type Parameter = (typeof PARAMETERS)[number]["key"];
export const PH_MIN = 5.5;
export const PH_MAX = 9;

export const LEVELS = [
  { color: "#cfe6ea", label: "Dentro del límite" },
  { color: "#e8976b", label: "Hasta 5 veces" },
  { color: "#cf5a2a", label: "5 a 25 veces" },
  { color: "#a02a1c", label: "25 a 100 veces" },
  { color: "#650f14", label: "Más de 100 veces" },
] as const;
export const PH_LEVELS = [
  { color: LEVELS[0].color, label: "Entre 5,5 y 9,0" },
  { color: LEVELS[3].color, label: "Fuera del rango" },
] as const;

const decimal = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 });

export interface Reading {
  value: string;
  short: string;
  comparison: string;
  level: number;
  color: string;
}

export function readParameter(
  sample: LabSample,
  key: Parameter,
): Reading | null {
  const { kind, value, display } = parseLabValue(sample[key]);
  if (value === null) return null;
  if (key === "ph") {
    const within = value >= PH_MIN && value <= PH_MAX;
    return {
      value: `pH ${display}`,
      short: display,
      level: within ? 0 : 3,
      color: PH_LEVELS[within ? 0 : 1].color,
      comparison: within
        ? "Dentro del rango de riego (5,5 a 9,0)"
        : value < PH_MIN
          ? "Más ácido que el rango de riego (5,5 a 9,0)"
          : "Más alcalino que el rango de riego (5,5 a 9,0)",
    };
  }
  const limit = PARAMETERS.find((p) => p.key === key)!.limit!;
  const ratio = value / limit;
  const level =
    kind === "below" || ratio <= 1
      ? 0
      : ratio <= 5
        ? 1
        : ratio <= 25
          ? 2
          : ratio <= 100
            ? 3
            : 4;
  const multiple = ratio < 10 ? decimal.format(ratio) : integer.format(ratio);
  return {
    value: `${display} mg/L`,
    short: level === 0 ? "≤ límite" : `${multiple}×`,
    level,
    color: LEVELS[level].color,
    comparison:
      level === 0
        ? `Dentro del límite de riego (${decimal.format(limit)} mg/L)`
        : `${multiple} veces el límite de riego (${decimal.format(limit)} mg/L)`,
  };
}

export interface SampleLocation {
  id: string;
  name: string;
  point: Point;
  note: string;
}

const plain = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const REGISTRY_NOTE = "Coordenadas de la estación DGA.";
const CANAL_NOTE =
  "Canal en OpenStreetMap; el informe no dice en qué punto del canal se tomó la muestra.";
const BRIDGE_NOTE =
  "Puente en OpenStreetMap; el informe no da la coordenada de la muestra.";
const SMA_NOTE =
  "Coordenadas del punto en la Resolución 3562 de la SMA; el informe no da la de la muestra.";
const EXTRA_STATIONS: Record<string, Point> = {
  "05721018": [-70.32896, -33.3444],
  "05735002": [-70.66878, -33.17052],
};
const BY_NAME: [RegExp, string][] = [
  [/^rio san francisco antes (de )?(estero )?yerba loca$/, "05721002"],
  [/^(rio san francisco en )?fra nsca obs\.?$/, "05721002"],
  [/^estero yerba loca antes (de )?junta (rio )?san francisco$/, "05721001"],
  [/^rio molina antes (de )?junta (rio )?san francisco$/, "05720001"],
  [/^(rio|mp-1) mapocho en los almendros$/, "05722002"],
  [/^mp-2\.1 mapocho en las hualtatas$/, "05730060"],
  [
    /^(mp-2\.2\b.*|rio mapocho )\bdespues de junta (estero|e\.) colina$/,
    "05730058",
  ],
  [/^mp-2\.3\b.*\bdespues de junta zanjon de la aguada$/, "05737020"],
  [
    /^rio mapocho (d\/junta con|despues de junta) zanjon de la aguada$/,
    "05737020",
  ],
  [/^(mp-2\b(-rio mapocho en)?|rio mapocho en) el monte$/, "05737005"],
  [/^p cabimbao\b/, "05748001"],
  [/^p desemboca\b/, "05748002"],
];
const NAMED_PLACES: [RegExp, SampleLocation][] = [
  [
    /^p puente ?\(puente lo gallardo\)$/,
    {
      id: "puente-lo-gallardo",
      name: "Puente Lo Gallardo",
      point: [-71.6081261, -33.6263615],
      note: BRIDGE_NOTE,
    },
  ],
  [
    /^ma-0?6$/,
    {
      id: "ma-6",
      name: "Desembocadura del río Maipo (MA-6)",
      point: [-71.59984, -33.63095],
      note: SMA_NOTE,
    },
  ],
  [
    /^rio maipo en naltahua$/,
    {
      id: "naltahua",
      name: "Río Maipo en Naltahua",
      point: [-70.91825, -33.72941],
      note: SMA_NOTE,
    },
  ],
  [
    /^las mercedes$/,
    {
      id: "canal-mercedes",
      name: "Canal Las Mercedes",
      point: [-70.8826, -33.5375],
      note: CANAL_NOTE,
    },
  ],
  [
    /^esperanza alto$/,
    {
      id: "canal-esperanza",
      name: "Canal Esperanza Alto",
      point: [-70.9182, -33.5699],
      note: CANAL_NOTE,
    },
  ],
  [
    /^tuc castillo y santa cruz$/,
    {
      id: "canal-castillo",
      name: "Canales Castillo y Santa Cruz",
      point: [-70.8737, -33.6131],
      note: CANAL_NOTE,
    },
  ],
];

function placeKey(station: string): string {
  const name = plain(station)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return /^confluencia (estero )?la disputada\b/.test(name)
    ? "confluencia la disputada"
    : name;
}

type Stations = EmergencyData["affected_areas"]["dga_monitoring_stations"];

export function locate(
  sample: LabSample,
  stations: Stations,
): SampleLocation | null {
  const name = plain(sample.station);
  const place = NAMED_PLACES.find(([pattern]) => pattern.test(name));
  if (place) return place[1];
  const code =
    sample.station_code?.split("-")[0] ??
    BY_NAME.find(([pattern]) => pattern.test(name))?.[1];
  if (!code) return null;
  const station = stations.find((item) => item.cod_bna === code);
  const point: Point | undefined = station
    ? [station.lon, station.lat]
    : EXTRA_STATIONS[code];
  return point
    ? {
        id: code,
        name: station?.name ?? sample.station,
        point,
        note: REGISTRY_NOTE,
      }
    : null;
}

export interface MappedSample {
  location: SampleLocation;
  sample: LabSample;
  reading: Reading;
  days: number;
  history: { date: string; reading: Reading }[];
}
export interface UnmappedSample {
  sample: LabSample;
  reading: Reading;
}

const DAY_MS = 86_400_000;
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

export function samplesUpTo(
  samples: LabSample[],
  stations: Stations,
  key: Parameter,
  date: string,
) {
  const places = new Map<string, MappedSample>();
  const unmapped = new Map<string, UnmappedSample>();
  const ordered = samples
    .filter((s) => s.sample_date <= date)
    .sort((a, b) => sampleSortKey(a).localeCompare(sampleSortKey(b)));
  for (const sample of ordered) {
    const reading = readParameter(sample, key);
    if (!reading) continue;
    const location = locate(sample, stations);
    if (!location) {
      unmapped.set(placeKey(sample.station), { sample, reading });
      continue;
    }
    const previous = (places.get(location.id)?.history ?? []).filter(
      (item) => item.date !== sample.sample_date,
    );
    places.set(location.id, {
      location,
      sample,
      reading,
      days: daysBetween(sample.sample_date, date),
      history: [...previous, { date: sample.sample_date, reading }],
    });
  }
  return {
    mapped: [...places.values()],
    unmapped: [...unmapped.values()].sort((a, b) =>
      sampleSortKey(b.sample).localeCompare(sampleSortKey(a.sample)),
    ),
  };
}

export type Topic = "origin" | "water" | "irrigation" | "wildlife" | "coast";
export const TOPICS: Record<Topic, string> = {
  origin: "Origen",
  water: "Agua potable",
  irrigation: "Riego",
  wildlife: "Fauna",
  coast: "Costa",
};

export interface Place {
  id: string;
  name: string;
  topic: Topic;
  point: Point;
  zoom: number;
  approximate?: string;
  facts: {
    text: string;
    date: string | null;
    source: string;
    host: string;
  }[];
}

export function buildPlaces(data: EmergencyData): Place[] {
  const m = data.measurements_and_impacts;
  const facts = [
    ...m.drinking_water.facts,
    ...m.agriculture.facts,
    ...m.coastal_ecosystem.facts,
    ...m.river_water_quality.other_reported_measurements,
  ].map((item) => ({
    text: item.fact,
    date: item.as_of ? formatAsOf(item.as_of) : null,
    source: item.source,
  }));
  const events = data.timeline.map((item) => ({
    text: item.event,
    date: formatDateCL(item.date),
    source: item.sources[0],
  }));

  const findFacts = (...snippets: string[]) =>
    snippets.map((snippet) => {
      const fact = [...facts, ...events].find((item) =>
        item.text.includes(snippet),
      );
      if (!fact)
        throw new Error(
          `map.ts: ningún hecho de emergency_data.json contiene "${snippet}"`,
        );
      return { ...fact, host: hostFromUrl(fact.source) };
    });

  const { coordinates } = data.affected_areas.origin;
  return [
    {
      id: "mine",
      name: "Mina Los Bronces",
      topic: "origin",
      point: [coordinates.lon, coordinates.lat],
      zoom: 12.5,
      facts: findFacts(
        "La SMA contó al menos 17 episodios",
        "quinto y más grave vertimiento",
        "Sernageomin clausura temporalmente",
      ),
    },
    {
      id: "dam",
      name: "Tranque Pérez Caldera",
      topic: "origin",
      point: [-70.3428, -33.2128],
      zoom: 13.2,
      facts: findFacts(
        "bombeo permanente para vaciar el tranque Pérez Caldera",
        "deterioro en el Tranque Pérez Caldera",
      ),
    },
    {
      id: "nilhue",
      name: "Puente Ñilhue",
      topic: "water",
      point: [-70.44353, -33.37211],
      zoom: 14,
      facts: findFacts("Puente Ñilhue"),
    },
    {
      id: "san-enrique",
      name: "Bocatoma San Enrique",
      topic: "water",
      point: [-70.4803, -33.3635],
      zoom: 14,
      approximate:
        "Punto aproximado: la ubicación exacta de la bocatoma no está en las fuentes.",
      facts: findFacts(
        "bocatoma San Enrique: 0,400 mg/L (31-dic 07:00",
        "6 de 8 plantas del sector oriente",
      ),
    },
    {
      id: "golf",
      name: "Club de Golf Los Leones",
      topic: "wildlife",
      point: [-70.593, -33.41167],
      zoom: 14.5,
      facts: findFacts("Club de Golf Los Leones reportó muerte"),
    },
    {
      id: "pelvin",
      name: "Puente Pelvín, Peñaflor",
      topic: "irrigation",
      point: [-70.90466, -33.61067],
      zoom: 13,
      approximate:
        "Punto aproximado: la fuente dice “cerca del puente Pelvín”.",
      facts: findFacts("cerca del puente Pelvín"),
    },
    {
      id: "confluence",
      name: "Junta del Mapocho con el Maipo",
      topic: "irrigation",
      point: [-71.0227, -33.714],
      zoom: 13,
      facts: findFacts("confluencia Mapocho-Maipo"),
    },
    {
      id: "wetland",
      name: "Humedal y desembocadura del Maipo",
      topic: "coast",
      point: [-71.6262, -33.621],
      zoom: 13.2,
      facts: findFacts(
        "1,34 mg/L en la desembocadura",
        "0,438 mg/L en la desembocadura (límite para riego",
        "muestrearon agua y sedimentos del estuario",
        "no habían confirmado que la contaminación llegara al océano",
        "GORE Valparaíso muestreó",
      ),
    },
  ];
}

export function buildCommunes(data: EmergencyData) {
  return data.affected_areas.communes.flatMap(({ name, impact }) => {
    const topic: Topic = /desembocadura/i.test(impact)
      ? "coast"
      : /agua potable/i.test(impact)
        ? "water"
        : "irrigation";
    return name.split(" / ").map((name) => ({ name, impact, topic }));
  });
}
export type MapCommune = ReturnType<typeof buildCommunes>[number];
