// @ts-check
import { defineConfig, fontProviders } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import vercel from "@astrojs/vercel";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  site: "https://mapocho-status.vercel.app",
  trailingSlash: "never",
  // Todo el sitio es estático, salvo /api/en-vivo.json.
  adapter: vercel(),
  integrations: [
    react(),
    sitemap({ filter: (pagina) => !pagina.endsWith("/prensa/oficial") }),
    {
      name: "plantilla-og",
      hooks: {
        "astro:config:setup": ({ command, injectRoute }) => {
          if (command === "dev") injectRoute({ pattern: "/og", entrypoint: "./src/og/og.astro" });
        },
      },
    },
  ],
  // Las fuentes se descargan en el build y se sirven desde el propio sitio.
  fonts: [
    {
      provider: fontProviders.google(),
      name: "Newsreader",
      // Eje óptico: trazos finos en los titulares, más firmes en el texto.
      options: { experimental: { variableAxis: { opsz: [["6", "72"]] } } },
      cssVariable: "--fuente-serif",
      weights: ["400 600"],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: ["Georgia", "serif"],
    },
    {
      provider: fontProviders.google(),
      name: "Geist",
      cssVariable: "--fuente-sans",
      weights: ["400 700"],
      styles: ["normal"],
      subsets: ["latin"],
      fallbacks: ["Arial", "sans-serif"],
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
});
