import type { APIRoute } from "astro";
import { leerEnVivo } from "../../lib/envivo";

export const prerender = false;

export const GET: APIRoute = async () => {
  const datos = await leerEnVivo();
  const completo = datos.gobierno && datos.laboratorio;
  return Response.json(datos, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      // La CDN consulta las fuentes como mucho cada 5 minutos; si algo falló, reintenta antes.
      "Cache-Control": completo
        ? "public, max-age=60, s-maxage=300, stale-while-revalidate=600"
        : "public, max-age=0, s-maxage=30",
    },
  });
};
