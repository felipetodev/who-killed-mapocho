import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Note } from "../lib/press";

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
function loadScript(src: string) {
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

type Theme = "dark" | "light";
const readTheme = (): Theme =>
  document.documentElement.dataset.theme === "dark" ? "dark" : "light";
function subscribeToTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    attributeFilter: ["data-theme"],
  });
  return () => observer.disconnect();
}
const useTheme = () =>
  useSyncExternalStore<Theme>(subscribeToTheme, readTheme, () => "light");

async function mountEmbed(note: Note, box: HTMLElement, theme?: Theme) {
  if (note.kind === "x") {
    await loadScript("https://platform.x.com/widgets.js");
    const tweet = await (window as Socials).twttr?.widgets?.createTweet(
      note.id,
      box,
      {
        lang: "es",
        dnt: true,
        theme,
        conversation: "none",
      },
    );
    if (!tweet) throw new Error("publicación no disponible");
    return;
  }
  const quote = document.createElement("blockquote");
  quote.className = "instagram-media";
  quote.dataset.instgrmCaptioned = "";
  quote.dataset.instgrmPermalink = `https://www.instagram.com/p/${note.id}/`;
  quote.dataset.instgrmVersion = "14";
  quote.style.cssText = "width:100%;margin:0";
  box.append(quote);
  const hasHeight = new Promise<void>((resolve) => {
    const observer = new MutationObserver(() => {
      if (!(Number(box.querySelector("iframe")?.getAttribute("height")) > 0))
        return;
      observer.disconnect();
      resolve();
    });
    observer.observe(box, {
      subtree: true,
      childList: true,
      attributeFilter: ["height"],
    });
  });
  await loadScript("https://www.instagram.com/embed.js");
  (window as Socials).instgrm?.Embeds.process();
  await hasHeight;
}

export default function PressWidget({
  note,
  fallback,
}: {
  note: Note;
  fallback: ReactNode;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [ready, setReady] = useState(false);
  const currentTheme = useTheme();
  const theme = note.kind === "x" ? currentTheme : undefined;

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setNear(true);
      },
      { rootMargin: "2000px" },
    );
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
    let active = true;
    const mount = box.current!;
    const slot = document.createElement("div");
    slot.inert = true;
    mount.append(slot);
    mountEmbed(note, slot, theme).then(
      () => {
        if (!active) return;
        while (mount.firstChild !== slot) mount.firstChild!.remove();
        slot.inert = false;
        setReady(true);
      },
      () => slot.remove(),
    );
    return () => {
      active = false;
      if (slot.inert) slot.remove();
    };
  }, [note, near, theme]);

  return (
    <div className="press-widget" ref={frame}>
      {!ready && fallback}
      <div ref={box} />
    </div>
  );
}
