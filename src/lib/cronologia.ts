import type { TimelineEvent } from "./types";

export interface TimelineDay {
  date: string;
  timed: TimelineEvent[];
  untimed: TimelineEvent[];
}

// El monitoreo agrega hechos al final del JSON aunque sean de días anteriores: el orden se resuelve acá.
// Los hechos sin hora van aparte y no se les supone un orden dentro del día.
export function groupTimelineByDay(timeline: TimelineEvent[]): TimelineDay[] {
  const days = new Map<string, TimelineDay>();
  for (const item of timeline) {
    const date = item.date.slice(0, 10);
    const day = days.get(date) ?? { date, timed: [], untimed: [] };
    (item.time ? day.timed : day.untimed).push(item);
    days.set(date, day);
  }
  for (const day of days.values()) day.timed.sort((a, b) => a.time!.localeCompare(b.time!));
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function latestTimelineEvent(timeline: TimelineEvent[]): TimelineEvent | undefined {
  const day = groupTimelineByDay(timeline).at(-1);
  return day?.timed.at(-1) ?? day?.untimed.at(-1);
}

export interface Hecho {
  id: string;
  date: string;
  time?: string;
  entrada: string;
  resto: string;
  frases: number;
  sources: string[];
}
export interface Dia {
  date: string;
  hechos: Hecho[];
}

// La primera frase es la entrada y el resto queda literal. Abreviaturas como "S.A." o "U. de Concepción" no cortan.
const CORTE = /(?<=[a-záéíóúñ0-9%)”"']{2}\.)\s+(?=[A-ZÁÉÍÓÚÑ“¿])/;

export function construirDias(days: TimelineDay[]): Dia[] {
  return days.map(({ date, timed, untimed }) => ({
    date,
    hechos: [...timed, ...untimed].map((item, i) => {
      const [entrada, ...otras] = item.event.split(CORTE);
      return { id: `${date}-${i}`, date, time: item.time || undefined, entrada, resto: otras.join(" "), frases: otras.length, sources: item.sources };
    }),
  }));
}
