import type { TimelineEvent } from "./types";

export interface TimelineDay {
  date: string;
  timed: TimelineEvent[];
  untimed: TimelineEvent[];
}

export function groupTimelineByDay(timeline: TimelineEvent[]): TimelineDay[] {
  const days = new Map<string, TimelineDay>();
  for (const item of timeline) {
    const date = item.date.slice(0, 10);
    const day = days.get(date) ?? { date, timed: [], untimed: [] };
    (item.time ? day.timed : day.untimed).push(item);
    days.set(date, day);
  }
  for (const day of days.values())
    day.timed.sort((a, b) => a.time!.localeCompare(b.time!));
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function latestTimelineEvent(
  timeline: TimelineEvent[],
): TimelineEvent | undefined {
  const day = groupTimelineByDay(timeline).at(-1);
  return day?.timed.at(-1) ?? day?.untimed.at(-1);
}

export interface DayEvent {
  id: string;
  date: string;
  time?: string;
  lead: string;
  rest: string;
  moreSentences: number;
  sources: string[];
}
export interface Day {
  date: string;
  events: DayEvent[];
}

const SENTENCE_BREAK = /(?<=[a-záéíóúñ0-9%)”"']{2}\.)\s+(?=[A-ZÁÉÍÓÚÑ“¿])/;

export function buildDays(days: TimelineDay[]): Day[] {
  return days.map(({ date, timed, untimed }) => ({
    date,
    events: [...timed, ...untimed].map((item, i) => {
      const [lead, ...others] = item.event.split(SENTENCE_BREAK);
      return {
        id: `${date}-${i}`,
        date,
        time: item.time || undefined,
        lead,
        rest: others.join(" "),
        moreSentences: others.length,
        sources: item.sources,
      };
    }),
  }));
}
