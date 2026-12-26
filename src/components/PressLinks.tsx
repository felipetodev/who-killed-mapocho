import type { Note } from "../lib/press";

export default function PressLinks({ note }: { note: Note }) {
  return (
    <p className="press-links">
      {note.links.map((link) => (
        <a key={link.url} href={link.url} rel="noreferrer">
          <span className="link">{link.text}</span>
        </a>
      ))}
    </p>
  );
}
