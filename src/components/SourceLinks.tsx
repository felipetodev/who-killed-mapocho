import { hostFromUrl } from "../lib/format";

export default function SourceLinks({ urls }: { urls: string[] }) {
  return urls.map((url) => (
    <a key={url} className="link" href={url} rel="noreferrer">
      {hostFromUrl(url)}
    </a>
  ));
}
