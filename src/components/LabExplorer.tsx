import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
} from "react";
import { Button } from "@ui-sdk/react/button";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import {
  createTooltipController,
  Tooltip,
  TooltipContent,
} from "@ui-sdk/react/tooltip";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  cifra,
  comparar,
  ejeFechas,
  escala,
  fechaCorta,
  mesCorto,
  numero,
  param,
  PARAMS,
  peor,
  type Clave,
  type Muestra,
} from "../lib/lab-chart";
import { PH_MAX, PH_MIN } from "../lib/mapa";

const ALTO = 360;
const RADIO_TOQUE = 32;

export default function LabExplorer({
  muestras,
  vertimiento,
}: {
  muestras: Muestra[];
  vertimiento: string | null;
}) {
  const [clave, setClave] = useState<Clave>("manganese_mg_l");
  const [fijada, setFijada] = useState<string | null>(null);
  const [cerca, setCerca] = useState<string | null>(null);
  const [tip] = useState(() => createTooltipController<Muestra>());
  const puntos = useRef(new Map<string, HTMLElement>());

  const eje = useMemo(
    () => ejeFechas(muestras, vertimiento),
    [muestras, vertimiento],
  );
  const { y, marcas } = useMemo(
    () => escala(muestras, clave),
    [muestras, clave],
  );
  const alto = useCallback((n: number) => (1 - y(n)) * ALTO, [y]);

  const desvio = useMemo(() => {
    const salida = new Map<string, number>();
    for (const fecha of eje.dias) {
      const puestos: { y: number; paso: number }[] = [];
      const delDia = muestras
        .filter((m) => m.fecha === fecha && m.valores[clave])
        .sort((a, b) => b.valores[clave]!.num - a.valores[clave]!.num);
      for (const m of delDia) {
        const py = alto(m.valores[clave]!.num);
        const paso =
          [0, 1, -1, 2, -2, 3, -3].find(
            (p) =>
              !puestos.some((q) => q.paso === p && Math.abs(q.y - py) < 12),
          ) ?? 0;
        puestos.push({ y: py, paso });
        salida.set(m.id, paso);
      }
    }
    return salida;
  }, [muestras, clave, eje, alto]);

  const conValor = muestras.filter((m) => m.valores[clave]);
  const fuera = conValor.filter((m) => m.valores[clave]!.fuera).length;
  const actual =
    conValor.find((m) => m.id === fijada) ?? peor(muestras, clave)!;
  const valor = actual.valores[clave]!;
  const mismoLugar = conValor.filter((m) => m.lugar === actual.lugar);
  const p = param(clave);
  const lineaAlta = alto(clave === "ph" ? PH_MAX : p.limite!);

  function buscar(event: MouseEvent) {
    let mejor: { id: string; d: number } | null = null;
    for (const m of conValor) {
      const caja = puntos.current.get(m.id)?.getBoundingClientRect();
      if (!caja) continue;
      const d = Math.hypot(
        caja.x + caja.width / 2 - event.clientX,
        caja.y + caja.height / 2 - event.clientY,
      );
      if (d < RADIO_TOQUE && (!mejor || d < mejor.d)) mejor = { id: m.id, d };
    }
    return mejor?.id ?? null;
  }
  function mostrar(id: string | null) {
    if (id === cerca) return;
    setCerca(id);
    const m = conValor.find((item) => item.id === id);
    if (m) void tip.open({ payload: m, anchor: puntos.current.get(m.id)! });
    else tip.close();
  }

  return (
    <div className="lab">
      <div className="lab-opciones mt-7">
        <SegmentedControl
          aria-label="Parámetro"
          value={clave}
          onValueChange={(k) => {
            if (k) {
              mostrar(null);
              setClave(k as Clave);
            }
          }}
        >
          <SegmentedControlIndicator />
          {PARAMS.map((item) => {
            const v = peor(muestras, item.key)?.valores[item.key];
            return (
              v && (
                <SegmentedControlItem key={item.key} value={item.key}>
                  <span>{item.label}</span>
                  <strong>
                    {item.key === "ph"
                      ? v.texto
                      : v.bajoDeteccion
                        ? v.texto.replace(" mg/L", "")
                        : `${cifra(v.veces!)}×`}
                  </strong>
                </SegmentedControlItem>
              )
            );
          })}
        </SegmentedControl>
      </div>
      <p className="meta mt-2">
        Bajo cada nombre, el valor más alto frente al límite. En el pH, el más
        bajo. El signo &lt; significa que se midió, pero hay menos de lo que el
        laboratorio puede detectar.
      </p>

      <p className="titular titular-3 mt-9" role="status">
        {fuera === 0
          ? `Ninguna de las ${conValor.length} muestras`
          : `${fuera} de ${conValor.length} muestras`}{" "}
        {clave === "ph"
          ? `${fuera === 0 ? "está" : "están"} fuera del rango de pH`
          : `${fuera === 0 ? "supera" : "superan"} el límite de ${p.frase}`}{" "}
        para riego.
      </p>

      <div className="lab-umbral">
        <div>
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- atajo para el mouse; con teclado se usa la barra de puntos */}
          <div
            className="lab-plano"
            style={{ height: ALTO }}
            onPointerMove={(e) => {
              if (e.pointerType === "mouse") mostrar(buscar(e));
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") mostrar(null);
            }}
            onClick={(e) => {
              const id = buscar(e);
              if (id) setFijada(id);
              mostrar(id);
            }}
          >
            {marcas.map((n) => (
              <div key={n} className="lab-marca" style={{ top: alto(n) }}>
                <span>{numero(n)}</span>
              </div>
            ))}
            <div className="lab-area">
              {mismoLugar.length > 1 && (
                <svg
                  key={`${clave}${actual.lugar}`}
                  className="lab-hilo"
                  viewBox={`0 0 100 ${ALTO}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <polyline
                    points={mismoLugar
                      .map(
                        (m) =>
                          `${eje.x(m.fecha)},${alto(m.valores[clave]!.num)}`,
                      )
                      .join(" ")}
                  />
                </svg>
              )}
              {clave === "ph" ? (
                <>
                  <div
                    className="lab-zona"
                    style={{ top: alto(PH_MIN), bottom: 0 }}
                  />
                  <div
                    className="lab-limite"
                    style={{ transform: `translateY(${alto(PH_MAX)}px)` }}
                  >
                    <span>Máximo para riego: 9,0</span>
                  </div>
                  <div
                    className="lab-limite"
                    style={{ transform: `translateY(${alto(PH_MIN)}px)` }}
                  >
                    <span data-debajo="">Mínimo para riego: 5,5</span>
                  </div>
                </>
              ) : (
                <>
                  <div
                    className="lab-zona"
                    style={{ top: 0, height: alto(p.limite!) }}
                  />
                  <div
                    className="lab-limite"
                    style={{ transform: `translateY(${alto(p.limite!)}px)` }}
                  >
                    <span data-debajo="">
                      Límite para riego: {numero(p.limite!)} mg/L
                    </span>
                  </div>
                </>
              )}
              {vertimiento && (
                <div
                  className="lab-derrame"
                  style={{ left: `${eje.x(vertimiento)}%` }}
                >
                  <span style={{ top: lineaAlta < 96 ? lineaAlta + 8 : 8 }}>
                    {fechaCorta(vertimiento)}: quinto vertimiento. Sin informes
                    posteriores.
                  </span>
                </div>
              )}
              <Toolbar aria-label={`Muestras de ${p.frase}, por fecha`}>
                {muestras.map((m) => {
                  const v = m.valores[clave];
                  const enLinea =
                    m.lugar === actual.lugar && mismoLugar.length > 1;
                  return (
                    <ToolbarButton
                      key={m.id}
                      className="lab-punto"
                      disabled={!v}
                      focusableWhenDisabled={false}
                      ref={(el: HTMLElement | null) => {
                        if (el) puntos.current.set(m.id, el);
                        else puntos.current.delete(m.id);
                      }}
                      aria-label={
                        v
                          ? `${fechaCorta(m.fecha)}, ${m.nombre}: ${v.texto}. ${comparar(clave, v)}`
                          : `${m.nombre}: sin dato`
                      }
                      aria-pressed={m.id === actual.id}
                      data-fuera={v?.fuera ? "" : undefined}
                      data-hueco={v?.bajoDeteccion ? "" : undefined}
                      data-sin={v ? undefined : ""}
                      data-actual={m.id === actual.id ? "" : undefined}
                      data-lugar={enLinea ? "" : undefined}
                      data-cerca={m.id === cerca ? "" : undefined}
                      style={
                        {
                          left: `${eje.x(m.fecha)}%`,
                          "--y": `${v ? alto(v.num) : ALTO}px`,
                          "--paso": enLinea ? 0 : (desvio.get(m.id) ?? 0),
                        } as CSSProperties
                      }
                      onFocus={(e) => {
                        if (e.currentTarget.matches(":focus-visible"))
                          mostrar(m.id);
                      }}
                      onBlur={() => mostrar(null)}
                      onClick={(e) => {
                        if (e.detail === 0) {
                          e.stopPropagation();
                          setFijada(m.id);
                        }
                      }}
                    />
                  );
                })}
              </Toolbar>
            </div>
          </div>
          <div className="lab-dias" aria-hidden="true">
            {eje.dias.map((d, i) => (
              <span key={d} style={{ left: `${eje.x(d)}%` }}>
                {Number(d.slice(8))}
                {mesCorto(d) !== (i > 0 && mesCorto(eje.dias[i - 1])) && (
                  <b>{mesCorto(d)}</b>
                )}
              </span>
            ))}
          </div>
          <ul className="lab-leyenda meta">
            <li>
              <i data-fuera="" />
              {clave === "ph" ? "Fuera del rango" : "Sobre el límite"}
            </li>
            <li>
              <i />
              {clave === "ph" ? "Dentro del rango" : "Dentro del límite"}
            </li>
            {conValor.some((m) => m.valores[clave]!.bajoDeteccion) && (
              <li>
                <i data-hueco="" />
                Bajo el límite de detección
              </li>
            )}
            {clave !== "ph" && (
              <li>En mg/L. Cada línea de la escala es 10 veces la anterior.</li>
            )}
          </ul>
        </div>

        <aside className="lab-ficha" aria-live="polite">
          <p className="meta">
            {fechaCorta(actual.fecha)}, {actual.hora} h
          </p>
          <h3 className="titular titular-3 mt-1">{actual.nombre}</h3>
          <p className="lab-cifra">
            {clave === "ph" ? (
              valor.texto
            ) : valor.fuera ? (
              <>
                {cifra(valor.veces!)} <small>veces el límite</small>
              </>
            ) : (
              <>{valor.texto}</>
            )}
          </p>
          <p className="mt-1">
            {clave === "ph"
              ? comparar(clave, valor)
              : valor.fuera
                ? `${valor.texto} de ${p.frase}`
                : comparar(clave, valor)}
          </p>
          {mismoLugar.length > 1 ? (
            <div className="mt-5">
              <p className="meta">El mismo lugar en el tiempo</p>
              <div className="lab-historial">
                {mismoLugar.map((m) => (
                  <Button
                    key={m.id}
                    aria-pressed={m.id === actual.id}
                    onClick={() => setFijada(m.id)}
                  >
                    <span>{fechaCorta(m.fecha)}</span>
                    <span>{m.valores[clave]!.texto}</span>
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <p className="meta mt-5">
              Este lugar tiene una sola muestra, así que no se puede ver si
              mejora o empeora.
            </p>
          )}
          <p className="meta mt-4">Nombre en el informe: {actual.literal}</p>
          <a
            className="enlace inline-flex min-h-11 items-center"
            href={actual.pdf}
            rel="noreferrer"
          >
            Informe {actual.informe} (PDF)
          </a>
        </aside>
      </div>

      <Tooltip
        controller={tip}
        onOpenChange={(abierto) => {
          if (!abierto) setCerca(null);
        }}
      >
        <TooltipContent<Muestra> className="lab-tip" sideOffset={6}>
          {({ payload: m }) => {
            const v = m?.valores[clave];
            return m && v ? (
              <>
                <strong>
                  {p.label} {v.texto}
                </strong>
                <span>{comparar(clave, v)}</span>
                <span>
                  {m.nombre}, {fechaCorta(m.fecha)}
                </span>
              </>
            ) : null;
          }}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
