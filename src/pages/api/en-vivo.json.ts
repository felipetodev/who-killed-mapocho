import type { APIRoute } from "astro";
import { getSecret } from "astro:env/server";
import { leerEnVivo } from "../../lib/envivo";

export const prerender = false;

export const GET: APIRoute = async () => {
  const datos = await leerEnVivo();
  // La región de Vercel ayuda a saber por qué falla la fuente.
  return Response.json({ region: getSecret("VERCEL_REGION") ?? null, ...datos }, {
    headers: {
      "Access-Control-Allow-Origin": "*",
      // El navegador siempre pregunta; la CDN consulta la fuente como mucho cada 5 minutos.
      // Si falló, reintenta antes.
      "Cache-Control": "public, max-age=0, must-revalidate",
      "Vercel-CDN-Cache-Control": datos.laboratorio ? "max-age=300, stale-while-revalidate=600" : "max-age=30",
    },
  });
};
