import { useState } from "react";
import {
  Combobox, ComboboxClear, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxLabel, ComboboxList, ComboboxTrigger,
} from "@ui-sdk/react/combobox";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import type { Commune, Course, Station } from "../lib/river";

interface Props {
  courses: Course[];
  communes: Commune[];
  stations: Station[];
  origin: { name: string; x: number; y: number };
  ratio: number;
}

// La búsqueda distingue ñ de n: así "penaflor" también encuentra Peñaflor.
const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function StationList({ stations }: { stations: Station[] }) {
  if (stations.length === 0) return <p className="mt-1 text-lg leading-snug">Ninguna estación de los datos corresponde a esta selección.</p>;
  return (
    <ul className="mt-1 divide-y divide-rule">
      {stations.map((station) => (
        <li key={station.id} className="py-2">
          <p className="text-lg leading-snug">{station.name}</p>
          <p className="text-base leading-snug text-ink-soft">{station.commune}. {station.types}. En registro: {station.status}</p>
        </li>
      ))}
    </ul>
  );
}

export default function RioExplorer({ courses, communes, stations, origin, ratio }: Props) {
  const [course, setCourse] = useState(courses[0].id);
  const [name, setName] = useState<string | null>(null);

  const commune = communes.find((item) => item.name === name);
  const communeNames = commune?.name.split(" / ") ?? [];
  const inCommune = stations.filter((station) => communeNames.includes(station.commune));
  const inCourse = (id: string) => stations.filter((station) => String(station.course) === id);
  const active = new Set((commune ? inCommune : inCourse(course)).map((station) => station.id));

  function chooseCourse(id: string | null) {
    if (!id) return;
    setCourse(id);
    setName(null);
  }

  return (
    <Tabs value={commune ? null : course} onValueChange={chooseCourse} orientation="vertical" className="rio">
      <div className="rio-search">
        <Combobox
          value={name}
          onValueChange={setName}
          itemToLabel={(value: string) => value}
          autoHighlight
          announcement={(change) =>
            change.type !== "results" ? null : change.count === 0 ? "Sin resultados" : change.count === 1 ? "1 comuna" : `${change.count} comunas`
          }
        >
          <ComboboxLabel className="block text-lg font-bold">Buscar comuna</ComboboxLabel>
          <div className="relative mt-2">
            <ComboboxInput placeholder="Escribe o elige una comuna" className="comuna-input" />
            <div className="absolute inset-y-0 right-0 flex">
              <ComboboxClear aria-label="Borrar comuna" className="comuna-btn">
                <svg className="h-4 w-4" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
              </ComboboxClear>
              <ComboboxTrigger aria-label="Ver todas las comunas" className="comuna-btn">
                <svg className="h-4 w-4" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3.5 6 4.5 4.5L12.5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </ComboboxTrigger>
            </div>
          </div>
          <ComboboxContent className="comuna-popup">
            <ComboboxEmpty className="text-lg leading-snug [&:not(:empty)]:px-4 [&:not(:empty)]:py-3">Los datos no describen un impacto para esa comuna.</ComboboxEmpty>
            <ComboboxList className="comuna-list">
              {communes.map((item) => (
                <ComboboxItem key={item.name} value={item.name} label={item.name} keywords={[plain(item.name)]} className="comuna-item">{item.name}</ComboboxItem>
              ))}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
      </div>

      <div className="rio-map min-w-0">
        <div className="map" style={{ aspectRatio: ratio }} role="img" aria-label="Mapa de puntos: ubicación de la faena y de las estaciones de la DGA.">
          {stations.map((station) => (
            <i key={station.id} className="dot" data-active={active.has(station.id) ? "" : undefined} style={{ left: `${station.x}%`, top: `${station.y}%` }} />
          ))}
          <i className="dot dot-origin" style={{ left: `${origin.x}%`, top: `${origin.y}%` }} />
        </div>
        <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-base text-ink-soft">
          <li className="flex items-center gap-2"><i className="dot dot-origin dot-key" />{origin.name}</li>
          <li className="flex items-center gap-2"><i className="dot dot-key" data-active="" />Estaciones DGA de {commune ? commune.name : courses.find((item) => item.id === course)?.name}</li>
          <li className="flex items-center gap-2"><i className="dot dot-key" />Otras estaciones DGA</li>
        </ul>
      </div>

      <TabsList aria-label="Cauces" className="rio-tabs">
        {courses.map((item) => <TabsTab key={item.id} value={item.id} className="course">{item.name}</TabsTab>)}
      </TabsList>

      <div className="rio-panel min-w-0 border-t-2 border-ink pt-5">
        <div role="status" data-comuna-result="">
          {commune && (
            <>
              <h3 className="font-serif text-[1.75rem] leading-tight">{commune.name}</h3>
              <p className="mt-3 text-lg leading-relaxed">{commune.impact}</p>
            </>
          )}
        </div>
        {commune && (
          <>
            <h4 className="mt-5 text-lg font-bold">Estaciones DGA</h4>
            <StationList stations={inCommune} />
          </>
        )}
        <div hidden={Boolean(commune)}>
          {courses.map((item) => (
            <TabsPanel key={item.id} value={item.id} keepMounted className="course-panel">
              <h3 className="font-serif text-[1.75rem] leading-tight">{item.name}</h3>
              <p className="mt-3 text-lg leading-relaxed">{item.role}</p>
              <h4 className="mt-5 text-lg font-bold">Última muestra DGA en los datos</h4>
              {item.sample ? (
                <>
                  <p className="mt-1 text-lg leading-snug">{item.sample.station}</p>
                  <p className="text-base text-ink-soft">{item.sample.when}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-x-6 sm:grid-cols-3">
                    {item.sample.values.map(({ label, value }) => (
                      <div key={label} className="border-t border-rule py-2"><dt className="text-base text-ink-soft">{label}</dt><dd className="text-lg font-bold">{value}</dd></div>
                    ))}
                  </dl>
                  <p className="flex flex-wrap gap-x-5 text-base">
                    <a className="inline-flex min-h-11 items-center underline underline-offset-4" href={item.sample.pdf} rel="noreferrer">Informe {item.sample.report} (PDF)</a>
                    <a className="inline-flex min-h-11 items-center underline underline-offset-4" href="/laboratorio">Ver todas las muestras</a>
                  </p>
                </>
              ) : (
                <p className="mt-1 text-lg leading-snug">Ninguna muestra de los datos nombra este cauce.</p>
              )}
              <h4 className="mt-4 text-lg font-bold">Estaciones DGA</h4>
              <StationList stations={inCourse(item.id)} />
            </TabsPanel>
          ))}
        </div>
      </div>
    </Tabs>
  );
}
