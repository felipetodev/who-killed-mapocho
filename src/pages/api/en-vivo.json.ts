import type { APIRoute } from "astro";
import { getSecret } from "astro:env/server";
import { readLiveData } from "../../lib/live-data";

export const prerender = false;

export const GET: APIRoute = async () => {
  const data = await readLiveData();
  return Response.json(
    { region: getSecret("VERCEL_REGION") ?? null, ...data },
    {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Vercel-CDN-Cache-Control": data.laboratorio
          ? "max-age=300, stale-while-revalidate=600"
          : "max-age=30",
      },
    },
  );
};
