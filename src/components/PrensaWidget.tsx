import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Nota } from "../lib/prensa";

type Socials = Window & {
  twttr?: {
    widgets?: {
      createTweet(
        id: string,
        el: HTMLElement,
        options: Record<string, unknown>,
      ): Promise<HTMLElement | undefined>;
    };
  };
  instgrm?: { Embeds: { process(): void } };
};

const scripts = new Map<string, Promise<void>>();
function cargar(src: string) {
  if (!scripts.has(src))
    scripts.set(
      src,
      new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = src;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`No cargó ${src}`));
        document.head.append(script);
      }),
    );
  return scripts.get(src)!;
}

type Tema = "dark" | "light";
const leerTema = (): Tema =>
  document.documentElement.dataset.tema === "oscuro" ? "dark" : "light";
function escucharTema(avisar: () => void) {
  const observador = new MutationObserver(avisar);
  observador.observe(document.documentElement, {
    attributeFilter: ["data-tema"],
  });
  return () => observador.disconnect();
}
const useTema = () =>
  useSyncExternalStore<Tema>(escucharTema, leerTema, () => "light");

async function armar(nota: Nota, caja: HTMLElement, tema?: Tema) {
  if (nota.tipo === "x") {
    await cargar("https://platform.x.com/widgets.js");
    const tweet = await (window as Socials).twttr?.widgets?.createTweet(
      nota.id,
      caja,
      {
        lang: "es",
        dnt: true,
        theme: tema,
        conversation: "none",
      },
    );
    if (!tweet) throw new Error("publicación no disponible");
    return;
  }
  const cita = document.createElement("blockquote");
  cita.className = "instagram-media";
  cita.dataset.instgrmCaptioned = "";
  cita.dataset.instgrmPermalink = `https://www.instagram.com/p/${nota.id}/`;
  cita.dataset.instgrmVersion = "14";
  cita.style.cssText = "width:100%;margin:0";
  caja.append(cita);
  const conAlto = new Promise<void>((resolve) => {
    const observador = new MutationObserver(() => {
      if (!(Number(caja.querySelector("iframe")?.getAttribute("height")) > 0))
        return;
      observador.disconnect();
      resolve();
    });
    observador.observe(caja, {
      subtree: true,
      childList: true,
      attributeFilter: ["height"],
    });
  });
  await cargar("https://www.instagram.com/embed.js");
  (window as Socials).instgrm?.Embeds.process();
  await conAlto;
}

export default function PrensaWidget({
  nota,
  copia,
}: {
  nota: Nota;
  copia: ReactNode;
}) {
  const marco = useRef<HTMLDivElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  const [cerca, setCerca] = useState(false);
  const [listo, setListo] = useState(false);
  const temaActual = useTema();
  const tema = nota.tipo === "x" ? temaActual : undefined;

  useEffect(() => {
    const observador = new IntersectionObserver(
      ([entrada]) => {
        if (entrada.isIntersecting) setCerca(true);
      },
      { rootMargin: "2000px" },
    );
    observador.observe(marco.current!);
    return () => observador.disconnect();
  }, []);

  useEffect(() => {
    if (!cerca) return;
    let vigente = true;
    const lugar = caja.current!;
    const hueco = document.createElement("div");
    hueco.inert = true;
    lugar.append(hueco);
    armar(nota, hueco, tema).then(
      () => {
        if (!vigente) return;
        while (lugar.firstChild !== hueco) lugar.firstChild!.remove();
        hueco.inert = false;
        setListo(true);
      },
      () => hueco.remove(),
    );
    return () => {
      vigente = false;
      if (hueco.inert) hueco.remove();
    };
  }, [nota, cerca, tema]);

  return (
    <div className="pr-widget" ref={marco}>
      {!listo && copia}
      <div ref={caja} />
    </div>
  );
}
