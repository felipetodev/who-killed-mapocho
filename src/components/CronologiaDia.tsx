import { useState } from "react";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import {
  Timeline,
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle,
} from "@ui-sdk/react/timeline";
import { Toggle } from "@ui-sdk/react/toggle";
import CronologiaFuentes from "./CronologiaFuentes";
import type { Dia, Hecho } from "../lib/cronologia";
import { formatDayMonthCL } from "../lib/format";

export default function CronologiaDia({ dia }: { dia: Dia }) {
  const largos = dia.hechos.filter((h) => h.resto).map((h) => h.id);
  const [abiertos, setAbiertos] = useState<ReadonlySet<string>>(
    () => new Set(dia.hechos.length === 1 ? largos : []),
  );
  const todos = abiertos.size === largos.length;
  const con = dia.hechos.filter((h) => h.time);
  const sin = dia.hechos.filter((h) => !h.time);

  function abrir(id: string, si: boolean) {
    const nuevo = new Set(abiertos);
    if (si) nuevo.add(id);
    else nuevo.delete(id);
    setAbiertos(nuevo);
  }

  const lista = (hechos: Hecho[], etiqueta: string) => (
    <Timeline
      loop={false}
      className="crono-lista"
      data-plano={con.length ? undefined : ""}
      aria-label={etiqueta}
    >
      {hechos.map((h) => (
        <TimelineItem key={h.id} className="crono-item">
          {h.time && (
            <TimelineTime
              className="crono-hora"
              dateTime={`${h.date}T${h.time}`}
            >
              {h.time}
            </TimelineTime>
          )}
          <TimelineMarker className="crono-marca" />
          <TimelineConnector className="crono-hilo" />
          <Collapsible
            className="crono-cuerpo"
            open={abiertos.has(h.id)}
            onOpenChange={(si) => abrir(h.id, si)}
          >
            <TimelineTitle className="crono-frase">{h.entrada}</TimelineTitle>
            {h.resto && (
              <CollapsiblePanel className="crono-panel">
                <TimelineDescription className="crono-resto-dia">
                  {h.resto}
                </TimelineDescription>
              </CollapsiblePanel>
            )}
            <div className="meta crono-pie-dia">
              {h.resto && (
                <CollapsibleTrigger className="crono-mas">
                  {abiertos.has(h.id)
                    ? "Mostrar menos"
                    : h.frases === 1
                      ? "Leer 1 frase más"
                      : `Leer ${h.frases} frases más`}
                  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="m3.5 6 4.5 4.5L12.5 6"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </CollapsibleTrigger>
              )}
              <CronologiaFuentes urls={h.sources} />
            </div>
          </Collapsible>
        </TimelineItem>
      ))}
    </Timeline>
  );

  return (
    <div>
      {largos.length > 1 && (
        <Toggle
          className="crono-boton crono-todos"
          pressed={todos}
          onPressedChange={(si) => setAbiertos(new Set(si ? largos : []))}
        >
          {todos
            ? "Mostrar solo la primera frase"
            : "Mostrar los textos completos"}
        </Toggle>
      )}
      {con.length > 0 && lista(con, `Hechos del ${formatDayMonthCL(dia.date)}`)}
      {con.length > 0 && sin.length > 0 && (
        <h3 className="meta crono-sin">Sin hora registrada</h3>
      )}
      {sin.length > 0 &&
        lista(sin, `Hechos sin hora del ${formatDayMonthCL(dia.date)}`)}
    </div>
  );
}
