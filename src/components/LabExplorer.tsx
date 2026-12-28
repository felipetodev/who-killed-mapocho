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
  formatRatio,
  compare,
  dateAxis,
  isNextDay,
  scale,
  shortDate,
  shortMonth,
  formatNumber,
  param,
  PARAMS,
  worst,
  type ParamKey,
  type Sample,
} from "../lib/lab-chart";
import { PH_MAX, PH_MIN } from "../lib/map";

const PLOT_HEIGHT = 360;
const TOUCH_RADIUS = 32;

export default function LabExplorer({
  samples,
  spillDate,
}: {
  samples: Sample[];
  spillDate: string | null;
}) {
  const [paramKey, setParamKey] = useState<ParamKey>("manganese_mg_l");
  const [pinned, setPinned] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [tip] = useState(() => createTooltipController<Sample>());
  const points = useRef(new Map<string, HTMLElement>());

  const axis = useMemo(
    () => dateAxis(samples, spillDate),
    [samples, spillDate],
  );
  const { y, ticks } = useMemo(
    () => scale(samples, paramKey),
    [samples, paramKey],
  );
  const yPx = useCallback((n: number) => (1 - y(n)) * PLOT_HEIGHT, [y]);

  const offsets = useMemo(() => {
    const result = new Map<string, number>();
    for (const date of axis.days) {
      const placed: { y: number; slot: number }[] = [];
      const sameDay = samples
        .filter((m) => m.date === date && m.values[paramKey])
        .sort((a, b) => b.values[paramKey]!.num - a.values[paramKey]!.num);
      for (const m of sameDay) {
        const py = yPx(m.values[paramKey]!.num);
        const slot =
          [0, 1, -1, 2, -2, 3, -3].find(
            (p) => !placed.some((q) => q.slot === p && Math.abs(q.y - py) < 12),
          ) ?? 0;
        placed.push({ y: py, slot });
        result.set(m.id, slot);
      }
    }
    return result;
  }, [samples, paramKey, axis, yPx]);

  const withValue = samples.filter((m) => m.values[paramKey]);
  const exceedCount = withValue.filter(
    (m) => m.values[paramKey]!.exceeds,
  ).length;
  const current =
    withValue.find((m) => m.id === pinned) ?? worst(samples, paramKey)!;
  const value = current.values[paramKey]!;
  const samePlace = withValue.filter((m) => m.place === current.place);
  const p = param(paramKey);
  const topLine = yPx(paramKey === "ph" ? PH_MAX : p.limit!);

  function nearestSample(event: MouseEvent) {
    let best: { id: string; d: number } | null = null;
    for (const m of withValue) {
      const box = points.current.get(m.id)?.getBoundingClientRect();
      if (!box) continue;
      const d = Math.hypot(
        box.x + box.width / 2 - event.clientX,
        box.y + box.height / 2 - event.clientY,
      );
      if (d < TOUCH_RADIUS && (!best || d < best.d)) best = { id: m.id, d };
    }
    return best?.id ?? null;
  }
  function showTip(id: string | null) {
    if (id === hovered) return;
    setHovered(id);
    const m = withValue.find((item) => item.id === id);
    if (m) void tip.open({ payload: m, anchor: points.current.get(m.id)! });
    else tip.close();
  }

  return (
    <div className="lab">
      <div className="lab-options mt-7">
        <SegmentedControl
          aria-label="Parámetro"
          value={paramKey}
          onValueChange={(k) => {
            if (k) {
              showTip(null);
              setParamKey(k as ParamKey);
            }
          }}
        >
          <SegmentedControlIndicator />
          {PARAMS.map((item) => {
            const v = worst(samples, item.key)?.values[item.key];
            return (
              v && (
                <SegmentedControlItem key={item.key} value={item.key}>
                  <span>{item.label}</span>
                  <strong>
                    {item.key === "ph"
                      ? v.text
                      : v.belowDetection
                        ? v.text.replace(" mg/L", "")
                        : `${formatRatio(v.ratio!)}×`}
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

      <p className="headline headline-3 mt-9" role="status">
        {exceedCount === 0
          ? `Ninguna de las ${withValue.length} muestras`
          : `${exceedCount} de ${withValue.length} muestras`}{" "}
        {paramKey === "ph"
          ? `${exceedCount === 0 ? "está" : "están"} fuera del rango de pH`
          : `${exceedCount === 0 ? "supera" : "superan"} el límite de ${p.phrase}`}{" "}
        para riego.
      </p>

      <div className="lab-layout">
        <div>
          {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- mouse shortcut; the toolbar of dots covers keyboard use */}
          <div
            className="lab-plot"
            style={{ height: PLOT_HEIGHT }}
            onPointerMove={(e) => {
              if (e.pointerType === "mouse") showTip(nearestSample(e));
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") showTip(null);
            }}
            onClick={(e) => {
              const id = nearestSample(e);
              if (id) setPinned(id);
              showTip(id);
            }}
          >
            {ticks.map((n) => (
              <div key={n} className="lab-tick" style={{ top: yPx(n) }}>
                <span>{formatNumber(n)}</span>
              </div>
            ))}
            <div className="lab-area">
              {samePlace.length > 1 && (
                <svg
                  key={`${paramKey}${current.place}`}
                  className="lab-trace"
                  viewBox={`0 0 100 ${PLOT_HEIGHT}`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <polyline
                    points={samePlace
                      .map(
                        (m) =>
                          `${axis.x(m.date)},${yPx(m.values[paramKey]!.num)}`,
                      )
                      .join(" ")}
                  />
                </svg>
              )}
              {paramKey === "ph" ? (
                <>
                  <div
                    className="lab-zone"
                    style={{ top: yPx(PH_MIN), bottom: 0 }}
                  />
                  <div
                    className="lab-limit"
                    style={{ transform: `translateY(${yPx(PH_MAX)}px)` }}
                  >
                    <span>Máximo para riego: 9,0</span>
                  </div>
                  <div
                    className="lab-limit"
                    style={{ transform: `translateY(${yPx(PH_MIN)}px)` }}
                  >
                    <span data-below="">Mínimo para riego: 5,5</span>
                  </div>
                </>
              ) : (
                <>
                  <div
                    className="lab-zone"
                    style={{ top: 0, height: yPx(p.limit!) }}
                  />
                  <div
                    className="lab-limit"
                    style={{ transform: `translateY(${yPx(p.limit!)}px)` }}
                  >
                    <span data-below="">
                      Límite para riego: {formatNumber(p.limit!)} mg/L
                    </span>
                  </div>
                </>
              )}
              {spillDate && (
                <div
                  className="lab-spill"
                  style={{ left: `${axis.x(spillDate)}%` }}
                >
                  <span style={{ top: topLine < 96 ? topLine + 8 : 8 }}>
                    {shortDate(spillDate)}: quinto vertimiento. Sin informes
                    posteriores.
                  </span>
                </div>
              )}
              <Toolbar aria-label={`Muestras de ${p.phrase}, por fecha`}>
                {samples.map((m) => {
                  const v = m.values[paramKey];
                  const onLine =
                    m.place === current.place && samePlace.length > 1;
                  return (
                    <ToolbarButton
                      key={m.id}
                      className="lab-dot"
                      disabled={!v}
                      focusableWhenDisabled={false}
                      ref={(el: HTMLElement | null) => {
                        if (el) points.current.set(m.id, el);
                        else points.current.delete(m.id);
                      }}
                      aria-label={
                        v
                          ? `${shortDate(m.date)}, ${m.name}: ${v.text}. ${compare(paramKey, v)}`
                          : `${m.name}: sin dato`
                      }
                      aria-pressed={m.id === current.id}
                      data-exceeds={v?.exceeds ? "" : undefined}
                      data-hollow={v?.belowDetection ? "" : undefined}
                      data-missing={v ? undefined : ""}
                      data-current={m.id === current.id ? "" : undefined}
                      data-same-place={onLine ? "" : undefined}
                      data-hovered={m.id === hovered ? "" : undefined}
                      style={
                        {
                          left: `${axis.x(m.date)}%`,
                          "--y": `${v ? yPx(v.num) : PLOT_HEIGHT}px`,
                          "--slot": onLine ? 0 : (offsets.get(m.id) ?? 0),
                        } as CSSProperties
                      }
                      onFocus={(e) => {
                        if (e.currentTarget.matches(":focus-visible"))
                          showTip(m.id);
                      }}
                      onBlur={() => showTip(null)}
                      onClick={(e) => {
                        if (e.detail === 0) {
                          e.stopPropagation();
                          setPinned(m.id);
                        }
                      }}
                    />
                  );
                })}
              </Toolbar>
            </div>
          </div>
          <div className="lab-days" aria-hidden="true">
            {axis.days.map((d, i) => (
              <span
                key={d}
                data-near={
                  isNextDay(d, axis.days[i + 1])
                    ? "next"
                    : isNextDay(axis.days[i - 1], d)
                      ? "previous"
                      : undefined
                }
                style={{ left: `${axis.x(d)}%` }}
              >
                {Number(d.slice(8))}
                {shortMonth(d) !== (i > 0 && shortMonth(axis.days[i - 1])) && (
                  <b>{shortMonth(d)}</b>
                )}
              </span>
            ))}
          </div>
          <ul className="lab-legend meta">
            <li>
              <i data-exceeds="" />
              {paramKey === "ph" ? "Fuera del rango" : "Sobre el límite"}
            </li>
            <li>
              <i />
              {paramKey === "ph" ? "Dentro del rango" : "Dentro del límite"}
            </li>
            {withValue.some((m) => m.values[paramKey]!.belowDetection) && (
              <li>
                <i data-hollow="" />
                Bajo el límite de detección
              </li>
            )}
            {paramKey !== "ph" && (
              <li>En mg/L. Cada línea de la escala es 10 veces la anterior.</li>
            )}
          </ul>
        </div>

        <aside className="lab-card" aria-live="polite">
          <p className="meta">
            {shortDate(current.date)}, {current.time} h
          </p>
          <h3 className="headline headline-3 mt-1">{current.name}</h3>
          <p className="lab-figure">
            {paramKey === "ph" ? (
              value.text
            ) : value.exceeds ? (
              <>
                {formatRatio(value.ratio!)} <small>veces el límite</small>
              </>
            ) : (
              <>{value.text}</>
            )}
          </p>
          <p className="mt-1">
            {paramKey === "ph"
              ? compare(paramKey, value)
              : value.exceeds
                ? `${value.text} de ${p.phrase}`
                : compare(paramKey, value)}
          </p>
          {samePlace.length > 1 ? (
            <div className="mt-5">
              <p className="meta">El mismo lugar en el tiempo</p>
              <div className="lab-history">
                {samePlace.map((m) => (
                  <Button
                    key={m.id}
                    aria-pressed={m.id === current.id}
                    onClick={() => setPinned(m.id)}
                  >
                    <span>{shortDate(m.date)}</span>
                    <span>{m.values[paramKey]!.text}</span>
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
          <p className="meta mt-4">Nombre en el informe: {current.literal}</p>
          <a
            className="link inline-flex min-h-11 items-center"
            href={current.pdf}
            rel="noreferrer"
          >
            Informe {current.report} (PDF)
          </a>
        </aside>
      </div>

      <Tooltip
        controller={tip}
        onOpenChange={(open) => {
          if (!open) setHovered(null);
        }}
      >
        <TooltipContent<Sample> className="lab-tip" sideOffset={6}>
          {({ payload: m }) => {
            const v = m?.values[paramKey];
            return m && v ? (
              <>
                <strong>
                  {p.label} {v.text}
                </strong>
                <span>{compare(paramKey, v)}</span>
                <span>
                  {m.name}, {shortDate(m.date)}
                </span>
              </>
            ) : null;
          }}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
