import { hostFromUrl } from "../lib/format";

export default function CronologiaFuentes({ urls }: { urls: string[] }) {
  return urls.map((url) => (
    <a key={url} className="enlace" href={url} rel="noreferrer">
      {hostFromUrl(url)}
    </a>
  ));
}
