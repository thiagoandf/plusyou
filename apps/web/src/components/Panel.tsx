import type { ReactNode } from "react";

/** The bordered box everything sits in: an uppercase title, an optional hint, and content. */
export function Panel({ title, hint, right, level: Heading = "h2", className = "", children }: {
  title: string;
  hint?: ReactNode;
  right?: ReactNode;
  level?: "h1" | "h2";
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`panel ${className}`}>
      <header className="panel-header">
        <Heading>{title}</Heading>
        {hint && <span className="hint">{hint}</span>}
        {right && <span className="panel-right">{right}</span>}
      </header>
      {children}
    </section>
  );
}
