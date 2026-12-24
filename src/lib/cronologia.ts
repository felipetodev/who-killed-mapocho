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
