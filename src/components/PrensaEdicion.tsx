import { useEffect, useRef, useState } from "react";
import { Button } from "@ui-sdk/react/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@ui-sdk/react/tabs";
import PrensaEnlaces from "./PrensaEnlaces";
import {
  contarNotas,
  nombreDia,
  porDia,
  type Grupo,
  type Nota,
} from "../lib/prensa";

const A_LA_VISTA = 6;
const FRANJAS = [
  { nombre: "Noche", de: "la noche", desde: "18:00" },
  { nombre: "Tarde", de: "la tarde", desde: "12:00" },
  { nombre: "Mañana", de: "la mañana", desde: "00:00" },
];

function franjas(notas: Nota[]) {
  const resto = [...notas];
  const salida = FRANJAS.map(({ nombre, de, desde }) => {
    const suyas = resto.filter((nota) => nota.hora && nota.hora >= desde);
    suyas.forEach((nota) => resto.splice(resto.indexOf(nota), 1));
    return { nombre, de, notas: suyas };
  });
  return [
    ...salida,
    { nombre: "Sin hora registrada", de: "ese día", notas: resto },
  ].filter((franja) => franja.notas.length > 0);
}

function Pie({ nota }: { nota: Nota }) {
  return (
    <p className="meta">
      <strong>{nota.medio}</strong>
      {nota.hora && <> · {nota.hora}</>}
    </p>
  );
}

function Puntos({ nota }: { nota: Nota }) {
  if (nota.puntos.length === 0) return null;
  return (
    <ul className="ed-puntos">
      {nota.puntos.map((punto) => (
        <li key={punto}>{punto}</li>
      ))}
    </ul>
  );
}

function Columna({
  nombre,
  de,
  notas,
  destino,
}: {
  nombre: string;
  de: string;
  notas: Nota[];
  destino?: string;
}) {
  const [todas, setTodas] = useState(
    () => notas.findIndex((nota) => nota.id === destino) >= A_LA_VISTA,
  );
  const faltan = notas.length - A_LA_VISTA;
  const visibles = todas || faltan <= 1 ? notas : notas.slice(0, A_LA_VISTA);
  return (
    <section className="ed-columna">
      <h3>
        {nombre} <span className="cuenta">{notas.length}</span>
      </h3>
      <ul>
        {visibles.map((nota) => (
          <li key={nota.id} id={nota.id}>
            <Collapsible defaultOpen={nota.id === destino}>
              <h4>
                <CollapsibleTrigger className="ed-titular">
                  <span className="titular">{nota.titulo}</span>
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
              </h4>
              <Pie nota={nota} />
              <CollapsiblePanel className="ed-desplegable">
                <div className="ed-detalle">
                  {nota.resumen && <p>{nota.resumen}</p>}
                  <Puntos nota={nota} />
                  <PrensaEnlaces nota={nota} />
                </div>
              </CollapsiblePanel>
            </Collapsible>
          </li>
        ))}
      </ul>
      {faltan > 1 && (
        <Button className="pr-boton" onClick={() => setTodas(!todas)}>
          {todas ? "Mostrar menos" : `Ver ${faltan} más de ${de}`}
        </Button>
      )}
    </section>
  );
}

function Dia({ grupo, destino }: { grupo: Grupo; destino?: string }) {
  const conResumen = grupo.notas.filter((nota) => nota.resumen);
  const [principal = grupo.notas[0], ...otras] = conResumen;
  const segundas = otras.slice(0, 2);
  const resto = grupo.notas.filter(
    (nota) => nota !== principal && !segundas.includes(nota),
  );
  return (
    <>
      <div className="ed-portada" data-sola={segundas.length ? undefined : ""}>
        <article className="ed-principal" id={principal.id}>
          <Pie nota={principal} />
          <h3 className="titular titular-2">{principal.titulo}</h3>
          {principal.resumen && (
            <p className="ed-resumen">{principal.resumen}</p>
          )}
          <Puntos nota={principal} />
          <PrensaEnlaces nota={principal} />
        </article>
        {segundas.length > 0 && (
          <div className="ed-segundas">
            {segundas.map((nota) => (
              <article key={nota.id} id={nota.id}>
                <Pie nota={nota} />
                <h3 className="titular titular-3">{nota.titulo}</h3>
                <p>{nota.resumen}</p>
                <Puntos nota={nota} />
                <PrensaEnlaces nota={nota} />
              </article>
            ))}
          </div>
        )}
      </div>
      {resto.length > 0 && (
        <div className="ed-columnas">
          {franjas(resto).map((franja) => {
            const suyo = franja.notas.find((nota) => nota.id === destino)?.id;
            return (
              <Columna
                key={`${franja.nombre} ${suyo ?? ""}`}
                destino={suyo}
                {...franja}
              />
            );
          })}
        </div>
      )}
    </>
  );
}

export default function PrensaEdicion({ notas }: { notas: Nota[] }) {
  const dias = porDia(notas);
  const [dia, setDia] = useState(dias[0].dia);
  const [destino, setDestino] = useState<string>();
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const leer = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const nota = notas.find((una) => una.id === id);
      if (!nota) return;
      setDia(nota.dia);
      setDestino(id);
    };
    leer();
    addEventListener("hashchange", leer);
    return () => removeEventListener("hashchange", leer);
  }, [notas]);
  useEffect(() => {
    if (destino)
      document.getElementById(destino)?.scrollIntoView({ behavior: "instant" });
  }, [destino]);

  return (
    <Tabs
      className="ed"
      value={dia}
      onValueChange={(v) => v && setDia(v)}
      ref={raiz}
    >
      <TabsList aria-label="Días" className="ed-dias">
        {dias.map((grupo) => (
          <TabsTab key={grupo.dia} value={grupo.dia} className="ed-dia">
            <span>{nombreDia(grupo.dia)}</span>
            <span className="meta">{contarNotas(grupo.notas.length)}</span>
          </TabsTab>
        ))}
        <TabsIndicator className="ed-marca" />
      </TabsList>
      {dias.map((grupo, i) => {
        const anterior = dias[i + 1];
        return (
          <TabsPanel key={grupo.dia} value={grupo.dia} className="ed-panel">
            <h2 className="sr-only">{nombreDia(grupo.dia)}</h2>
            <Dia grupo={grupo} destino={destino} />
            {anterior && (
              <Button
                className="pr-boton ed-anterior"
                onClick={() => {
                  setDia(anterior.dia);
                  raiz.current?.scrollIntoView({ behavior: "instant" });
                }}
              >
                Seguir: {nombreDia(anterior.dia)}
                <span className="meta">
                  {contarNotas(anterior.notas.length)}
                </span>
              </Button>
            )}
          </TabsPanel>
        );
      })}
    </Tabs>
  );
}
