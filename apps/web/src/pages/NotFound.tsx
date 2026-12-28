import { Link } from "react-router";

export function NotFound() {
  return (
    <div className="empty">
      <title>Not found</title>
      <h1>There's nothing at this address</h1>
      <p>The recipe may have been deleted, or the link may be mistyped.</p>
      <Link to="/" className="button">See all recipes</Link>
    </div>
  );
}
