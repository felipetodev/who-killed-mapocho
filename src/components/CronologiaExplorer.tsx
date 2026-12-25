import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { Button } from "@ui-sdk/react/button";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import CronologiaFuentes from "./CronologiaFuentes";
import CronologiaDia from "./CronologiaDia";
import type { Dia } from "../lib/cronologia";
import { formatDateCL, formatDayMonthCL, formatMonthCL } from "../lib/format";

const POR_FILA = 3;
type Vista = "hecho" | "dia";
const ANCLA = "#dia-";
const contar = (n: number) => `${n} ${n === 1 ? "hecho" : "hechos"}`;

function calendario(desde: string, hasta: string) {
  const salida: string[] = [];
  for (let t = Date.parse(desde); t <= Date.parse(hasta); t += 864e5)
    salida.push(new Date(t).toISOString().slice(0, 10));
  return salida;
}

export default function CronologiaExplorer({ dias }: { dias: Dia[] }) {
  const hechos = useMemo(() => dias.flatMap((d) => d.hechos), [dias]);
  const fechas = useMemo(
    () => calendario(dias[0].date, dias.at(-1)!.date),
    [dias],
  );
  const [vista, setVista] = useState<Vista>("hecho");
  const [{ i, sentido }, setPaso] = useState(() => {
    const ultimo = hechos.findLastIndex((h) => h.time);
    return { i: ultimo < 0 ? hechos.length - 1 : ultimo, sentido: 0 };
  });
  const actual = hechos[i];
  const nDia = dias.findIndex((d) => d.date === actual.date);
  const dia = dias[nDia];
  const enDia = vista === "dia";
  const clave = enDia ? dia.date : actual.id;

  const puntos = useRef<(HTMLElement | null)[]>([]);
  const marco = useRef<HTMLDivElement>(null);
  const mando = useRef<HTMLDivElement>(null);
  const contenido = useRef<HTMLDivElement>(null);

  const ir = (n: number) =>
    setPaso((antes) =>
      n === antes.i ? antes : { i: n, sentido: Math.sign(n - antes.i) },
    );
  const irADia = (date: string) => {
    if (date !== actual.date) ir(hechos.findIndex((h) => h.date === date));
  };

  useEffect(() => {
    const leer = () => {
      const n = hechos.findIndex((h) => `${ANCLA}${h.date}` === location.hash);
      if (n < 0) return;
      setVista("dia");
      setPaso({ i: n, sentido: 0 });
    };
    leer();
    addEventListener("hashchange", leer);
    return () => removeEventListener("hashchange", leer);
  }, [hechos]);

  const ancla = enDia ? ANCLA + actual.date : "";
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    if (ancla !== location.hash)
      history.replaceState(
        history.state,
        "",
        ancla || location.pathname + location.search,
      );
  }, [ancla]);

  useEffect(() => {
    const m = marco.current!;
    const x =
      puntos.current[i]!.getBoundingClientRect().left -
      m.getBoundingClientRect().left;
    if (x < 24 || x > m.clientWidth - 24) m.scrollLeft += x - m.clientWidth / 2;
  }, [i]);

  useLayoutEffect(() => {
    const sobra =
      contenido.current!.getBoundingClientRect().top -
      (64 + mando.current!.offsetHeight);
    if (sobra < 0) scrollBy({ top: sobra, behavior: "instant" });
  }, [clave, vista]);

  function elegir(e: MouseEvent) {
    if (e.detail === 0) return;
    let mejor = { n: i, d: Infinity };
    puntos.current.forEach((p, n) => {
      if (!p) return;
      const r = p.getBoundingClientRect();
      const d = Math.hypot(
        (r.x + r.width / 2 - e.clientX) * 3,
        r.y + r.height / 2 - e.clientY,
      );
      if (d < mejor.d) mejor = { n, d };
    });
    if (enDia) irADia(hechos[mejor.n].date);
    else ir(mejor.n);
  }

  const paso = enDia
    ? {
        antes: dias[nDia - 1] && {
          texto: formatDayMonthCL(dias[nDia - 1].date),
          hacer: () => irADia(dias[nDia - 1].date),
        },
        despues: dias[nDia + 1] && {
          texto: formatDayMonthCL(dias[nDia + 1].date),
          hacer: () => irADia(dias[nDia + 1].date),
        },
      }
    : {
        antes: i > 0 && { texto: "Anterior", hacer: () => ir(i - 1) },
        despues: i < hechos.length - 1 && {
          texto: "Siguiente",
          hacer: () => ir(i + 1),
        },
      };

  const alto = Math.ceil(
    Math.max(...dias.map((d) => d.hechos.length)) / POR_FILA,
  );
  return (
    <div className="crono">
      <div className="crono-marco" ref={marco}>
        <Toolbar
          className="crono-mapa"
          loop={false}
          aria-label="Todos los hechos, por fecha"
          onClick={elegir}
          style={{ "--dias": fechas.length, "--alto": alto } as CSSProperties}
        >
          {fechas.map((f, c) => {
            const delDia = dias.find((d) => d.date === f)?.hechos ?? [];
            const esActual = f === actual.date;
            return (
              <div key={f} className="crono-dia">
                <div className="crono-puntos">
                  {delDia.map((h) => {
                    const k = hechos.indexOf(h);
                    return (
                      <ToolbarButton
                        key={h.id}
                        className="crono-punto"
                        ref={(el: HTMLElement | null) => {
                          puntos.current[k] = el;
                        }}
                        disabled={enDia}
                        focusableWhenDisabled={false}
                        aria-label={`${formatDayMonthCL(h.date)}${h.time ? `, ${h.time}` : ""}: ${h.entrada}`}
                        aria-pressed={!enDia && k === i}
                        data-leido={enDia || k < i ? "" : undefined}
                        data-del-dia={enDia && esActual ? "" : undefined}
                        onFocus={(e) => {
                          if (e.currentTarget.matches(":focus-visible")) ir(k);
                        }}
                      />
                    );
                  })}
                </div>
                <div className="crono-num">
                  {delDia.length > 0 && (
                    <ToolbarButton
                      aria-label={`${formatDayMonthCL(f)}: ver ${delDia.length === 1 ? "el hecho" : `los ${delDia.length} hechos`} del día`}
                      aria-pressed={enDia && esActual}
                      data-actual={esActual ? "" : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        setVista("dia");
                        irADia(f);
                      }}
                    >
                      {Number(f.slice(8))}
                    </ToolbarButton>
                  )}
                  {(c === 0 || f.endsWith("-01")) && (
                    <span aria-hidden="true">{formatMonthCL(f)}</span>
                  )}
                </div>
              </div>
            );
          })}
        </Toolbar>
      </div>

      <div className="crono-mando" ref={mando}>
        <SegmentedControl
          className="crono-vista"
          aria-label="Qué mostrar"
          value={vista}
          onValueChange={(v) => {
            if (v) setVista(v as Vista);
          }}
        >
          <SegmentedControlIndicator />
          <SegmentedControlItem value="hecho">Un hecho</SegmentedControlItem>
          <SegmentedControlItem value="dia">Todo el día</SegmentedControlItem>
        </SegmentedControl>
        <div className="crono-pasos">
          <Button
            className="crono-boton"
            disabled={!paso.antes}
            aria-label={
              enDia
                ? `Día anterior${paso.antes ? `: ${paso.antes.texto}` : ""}`
                : "Hecho anterior"
            }
            onClick={() => paso.antes && paso.antes.hacer()}
          >
            ←<span>{paso.antes ? paso.antes.texto : "Anterior"}</span>
          </Button>
          <Button
            className="crono-boton"
            disabled={!paso.despues}
            aria-label={
              enDia
                ? `Día siguiente${paso.despues ? `: ${paso.despues.texto}` : ""}`
                : "Hecho siguiente"
            }
            onClick={() => paso.despues && paso.despues.hacer()}
          >
            <span>{paso.despues ? paso.despues.texto : "Siguiente"}</span>→
          </Button>
        </div>
      </div>

      <div className="crono-hecho" ref={contenido}>
        <div className="crono-fecha" role="status">
          <h2 className="titular titular-3">
            <time dateTime={actual.date}>{formatDateCL(actual.date)}</time>
          </h2>
          <p className="meta mt-1">
            {enDia
              ? contar(dia.hechos.length)
              : `${actual.time ? `${actual.time} h` : "Sin hora registrada"}. Hecho ${i + 1} de ${hechos.length}`}
          </p>
        </div>
        <div
          key={clave}
          className="crono-texto"
          aria-live={enDia ? undefined : "polite"}
          style={{ "--sentido": sentido } as CSSProperties}
        >
          {enDia ? (
            <CronologiaDia dia={dia} />
          ) : (
            <>
              <p
                className="titular crono-entrada"
                data-largo={actual.entrada.length > 240 ? "" : undefined}
              >
                {actual.entrada}
              </p>
              {actual.resto && <p className="crono-resto">{actual.resto}</p>}
              <p className="meta crono-fuentes mt-5">
                <CronologiaFuentes urls={actual.sources} />
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
