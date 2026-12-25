import type { Nota } from "../lib/prensa";

export default function PrensaEnlaces({ nota }: { nota: Nota }) {
  return (
    <p className="pr-enlaces">
      {nota.enlaces.map((enlace) => (
        <a key={enlace.url} href={enlace.url} rel="noreferrer">
          <span className="enlace">{enlace.texto}</span>
        </a>
      ))}
    </p>
  );
}
