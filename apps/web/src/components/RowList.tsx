import { ArrowDownIcon, ArrowUpIcon, TrashIcon } from "@phosphor-icons/react";
import type { Language } from "@plusyou/core";
import { type ReactNode, useState } from "react";
import { useMessages } from "../i18n/index.ts";
import { anyText, blankSection, type SectionRow } from "../lib/recipe-form.ts";

type Item = { id: number; kind: "item" };

/** An editable, reorderable list of items and section headings. */
export function RowList<R extends Item>({ rows, language, onChange, kind, blank, parse, children }: {
  rows: (R | SectionRow)[];
  /** The language section headings are being edited in. */
  language: Language;
  onChange: (rows: (R | SectionRow)[]) => void;
  kind: "ingredient" | "step";
  blank: () => R;
  /** Turns pasted text into rows. */
  parse: (text: string) => (R | SectionRow)[];
  /** Renders one item. `addBelow` starts a new row after it. */
  children: (row: R, update: (changes: Partial<R>) => void, options: { autoFocus: boolean; addBelow: () => void }) => ReactNode;
}) {
  const { cancel, rows: m } = useMessages();
  const [focusId, setFocusId] = useState<number | null>(null);
  const [pasted, setPasted] = useState<string | null>(null);

  const insert = (row: R | SectionRow, at = rows.length) => {
    setFocusId(row.id);
    onChange([...rows.slice(0, at), row, ...rows.slice(at)]);
  };
  const replace = (index: number, row: R | SectionRow) => onChange(rows.map((old, i) => (i === index ? row : old)));
  const move = (index: number, by: number) => {
    const next = [...rows];
    next.splice(index + by, 0, ...next.splice(index, 1));
    onChange(next);
  };

  let count = 0;
  return (
    <div className="row-list">
      <ol>
        {rows.map((row, index) => {
          const label = row.kind === "section" ? m.section : m[kind].numbered(++count);
          return (
            <li key={row.id} className={row.kind === "section" ? "row section-row" : "row"}>
              {row.kind === "section" ? (
                <input
                  aria-label={m.sectionHeading}
                  placeholder={anyText(row.title) || m.sectionPlaceholder}
                  autoFocus={row.id === focusId}
                  value={row.title[language] ?? ""}
                  onChange={(e) => replace(index, { ...row, title: { ...row.title, [language]: e.target.value } })}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    insert(blank(), index + 1);
                  }}
                />
              ) : (
                children(row, (changes) => replace(index, { ...row, ...changes }), {
                  autoFocus: row.id === focusId,
                  addBelow: () => insert(blank(), index + 1),
                })
              )}
              <span className="row-tools">
                <button type="button" className="icon-button" aria-label={m.moveUp(label)} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUpIcon /></button>
                <button type="button" className="icon-button" aria-label={m.moveDown(label)} disabled={index === rows.length - 1} onClick={() => move(index, 1)}><ArrowDownIcon /></button>
                <button type="button" className="icon-button" aria-label={m.remove(label)} onClick={() => onChange(rows.filter((_, i) => i !== index))}><TrashIcon /></button>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="row-actions">
        <button type="button" className="button" onClick={() => insert(blank())}>{m[kind].add}</button>
        <button type="button" className="link-button" onClick={() => insert(blankSection())}>{m.addSection}</button>
        {pasted === null && <button type="button" className="link-button" onClick={() => setPasted("")}>{m.pasteList}</button>}
      </div>
      {pasted !== null && (
        <div className="paste">
          <label className="field">
            <span>{m[kind].pasteHint}</span>
            <textarea rows={6} autoFocus value={pasted} onChange={(e) => setPasted(e.target.value)} />
          </label>
          <div className="row-actions">
            <button
              type="button"
              className="button"
              disabled={!pasted.trim()}
              onClick={() => {
                const untouched = JSON.stringify({ ...blank(), id: 0 });
                onChange([...rows.filter((row) => JSON.stringify({ ...row, id: 0 }) !== untouched), ...parse(pasted)]);
                setPasted(null);
              }}
            >
              {m.addPasted}
            </button>
            <button type="button" className="link-button" onClick={() => setPasted(null)}>{cancel}</button>
          </div>
        </div>
      )}
    </div>
  );
}
