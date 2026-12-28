import { Link } from "react-router";
import { useMessages } from "../i18n/index.ts";

export function NotFound() {
  const m = useMessages().notFound;
  return (
    <div className="empty">
      <title>{m.title}</title>
      <h1>{m.heading}</h1>
      <p>{m.explanation}</p>
      <Link to="/" className="button">{m.seeAll}</Link>
    </div>
  );
}
