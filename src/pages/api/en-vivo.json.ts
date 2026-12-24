import type { APIRoute } from "astro";
import { leerEnVivo } from "../../lib/envivo";

export const prerender = false;

export const GET: APIRoute = async () => {
  const datos = await leerEnVivo();
  const completo = datos.gobierno && datos.laboratorio;
  return Response.json(datos, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      // El navegador siempre pregunta; la CDN consulta las fuentes como mucho cada 5 minutos.
      // Si algo falló, reintenta antes.
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Vercel-CDN-Cache-Control": completo ? "max-age=300, stale-while-revalidate=600" : "max-age=30",
    },
  });
};
