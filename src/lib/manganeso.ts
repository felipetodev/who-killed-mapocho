import type { Reporte } from "./envivo";

const REPORTE = "https://www.gob.cl/reportemapocho/";
const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];
const DIA_MS = 864e5;

export interface Lectura {
  fecha: string;
  valor: string;
  fuente: string;
}

export const numero = (texto: string) => Number(texto.replace(",", "."));

export const instante = (fecha: string) =>
  Date.parse(fecha.includes("T") ? fecha : `${fecha}T12:00-03:00`);

export function fechaDe(texto: string, consultado: string): string | null {
  const [, dia, mes] = texto.match(/(\d{1,2}) de ([a-z]+)/i) ?? [];
  const indice = MESES.indexOf(mes?.toLowerCase());
  if (indice < 0) return null;
  const limite = Date.parse(consultado) + DIA_MS;
  const enAnio = (anio: number) =>
    `${anio}-${String(indice + 1).padStart(2, "0")}-${dia.padStart(2, "0")}`;
  const anio = new Date(consultado).getUTCFullYear();
  const fecha = enAnio(anio);
  return instante(fecha) > limite ? enAnio(anio - 1) : fecha;
}

function desfase(fecha: string): string {
  const zona = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Santiago",
    timeZoneName: "longOffset",
  })
    .formatToParts(new Date(`${fecha}T12:00Z`))
    .find(({ type }) => type === "timeZoneName");
  return zona!.value.replace("GMT", "");
}

export function lecturaDelReporte(
  reporte: Pick<Reporte, "consultado" | "estados">,
): Lectura | null {
  const estado = reporte.estados.find(({ titulo }) =>
    /manganeso/i.test(titulo),
  );
  const valor = estado?.valor.match(
    /^(\d+(?:,\d+)?)\s*mg\/L.*San Enrique/i,
  )?.[1];
  const dia = estado && fechaDe(estado.fuente, reporte.consultado);
  if (!valor || !dia) return null;
  const hora = estado.fuente.match(/a las (\d{1,2}:\d{2})/)?.[1];
  return {
    fecha: hora ? `${dia}T${hora.padStart(5, "0")}${desfase(dia)}` : dia,
    valor,
    fuente: REPORTE,
  };
}

export function conLectura(
  serie: Lectura[],
  lectura: Lectura | null,
): Lectura[] {
  if (!lectura) return serie;
  const repetida = serie.findIndex(({ fecha }) => fecha === lectura.fecha);
  if (repetida >= 0) return serie.with(repetida, lectura);
  const ultima = serie.at(-1);
  if (!ultima) return [lectura];
  const dia = lectura.fecha.slice(0, 10);
  const diaUltima = ultima.fecha.slice(0, 10);
  const sinHora = !lectura.fecha.includes("T");
  if (sinHora && dia === diaUltima)
    return lectura.valor === ultima.valor ? serie : [...serie, lectura];
  return instante(lectura.fecha) > instante(ultima.fecha)
    ? [...serie, lectura]
    : serie;
}
