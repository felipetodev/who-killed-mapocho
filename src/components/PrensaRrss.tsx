import { useEffect, useRef, useState } from "react";
import { Button } from "@ui-sdk/react/button";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { SECTIONS, type Section } from "../lib/feed";
import { nombreDia, type Nota } from "../lib/prensa";
import PrensaEnlaces from "./PrensaEnlaces";
import PrensaWidget from "./PrensaWidget";

const TANDA = 9;
const ANCHO_MINIMO = 320;
const ORIGENES = Object.keys(SECTIONS) as Section[];
type Filtro = Section | "todas";

function useColumnas() {
  const marco = useRef<HTMLDivElement>(null);
  const [columnas, setColumnas] = useState<number>();
  useEffect(() => {
    const observador = new ResizeObserver(([entrada]) => {
      const caben = Math.floor(entrada.contentRect.width / ANCHO_MINIMO);
      setColumnas(Math.min(3, Math.max(1, caben)));
    });
    observador.observe(marco.current!);
    return () => observador.disconnect();
  }, []);
  return { marco, columnas };
}

function Publicacion({ nota }: { nota: Nota }) {
  return (
    <article id={nota.id}>
      <p className="meta rs-origen">
        <strong>{SECTIONS[nota.origen].label}</strong>
        {" · "}
        {nombreDia(nota.dia)}
        {nota.hora && `, ${nota.hora}`}
      </p>
      <PrensaWidget
        nota={nota}
        copia={
          <div className="card rs-copia">
            <h2>{nota.fuente}</h2>
            <p>{nota.titulo}</p>
            {nota.texto && <p>{nota.texto}</p>}
            <PrensaEnlaces nota={nota} />
          </div>
        }
      />
    </article>
  );
}

export default function PrensaRrss({ notas }: { notas: Nota[] }) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [cuantas, setCuantas] = useState(TANDA);
  const [destino, setDestino] = useState<string>();
  const { marco, columnas } = useColumnas();

  useEffect(() => {
    const leer = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const n = notas.findIndex((nota) => nota.id === id);
      if (n < 0) return;
      setFiltro("todas");
      setCuantas(Math.ceil((n + 1) / TANDA) * TANDA);
      setDestino(id);
    };
    leer();
    addEventListener("hashchange", leer);
    return () => removeEventListener("hashchange", leer);
  }, [notas]);
  useEffect(() => {
    if (destino && columnas)
      document.getElementById(destino)?.scrollIntoView({ behavior: "instant" });
  }, [destino, columnas]);

  const propias =
    filtro === "todas" ? notas : notas.filter((n) => n.origen === filtro);
  const visibles = propias.slice(0, cuantas);
  const quedan = propias.length - visibles.length;
  const opciones: { valor: Filtro; texto: string; n: number }[] = [
    { valor: "todas", texto: "Todas", n: notas.length },
    ...ORIGENES.map((origen) => ({
      valor: origen,
      texto: SECTIONS[origen].label,
      n: notas.filter((nota) => nota.origen === origen).length,
    })),
  ];
  return (
    <div className="rs">
      <div className="rs-barra">
        <SegmentedControl
          className="rs-filtro"
          aria-label="Origen de las publicaciones"
          value={filtro}
          onValueChange={(v) => {
            if (!v) return;
            setFiltro(v as Filtro);
            setCuantas(TANDA);
          }}
        >
          <SegmentedControlIndicator />
          {opciones.map(({ valor, texto, n }) => (
            <SegmentedControlItem key={valor} value={valor}>
              {texto} <span className="rs-n">{n}</span>
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        {(filtro === "todas" || filtro === "calle") && (
          <p className="meta">
            La Calle es lo que publican las personas. Este sitio no verifica su
            contenido.
          </p>
        )}
      </div>
      <div
        className="rs-mural"
        data-medido={columnas ? "" : undefined}
        ref={marco}
      >
        {Array.from({ length: columnas ?? 3 }, (_, c) => (
          <div key={c} className="rs-columna">
            {visibles
              .filter((_, i) => i % (columnas ?? 3) === c)
              .map((nota) => (
                <Publicacion key={nota.id} nota={nota} />
              ))}
          </div>
        ))}
      </div>
      {quedan > 0 && (
        <Button
          className="pr-boton rs-mas"
          onClick={() => setCuantas(cuantas + TANDA)}
        >
          Ver {Math.min(TANDA, quedan)} más
          <span className="meta">
            {visibles.length} de {propias.length}
          </span>
        </Button>
      )}
    </div>
  );
}
