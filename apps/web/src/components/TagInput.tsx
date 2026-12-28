import { normalizeTag } from "@plusyou/core";
import { XIcon } from "@phosphor-icons/react";
import { useState } from "react";

export function TagInput({ tags, known, onChange }: {
  tags: string[];
  known: string[];
  onChange: (tags: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const add = (text: string) => {
    const added = text.split(",").map(normalizeTag).filter(Boolean);
    if (added.length) onChange([...new Set([...tags, ...added])]);
    setDraft("");
  };
  return (
    <div className="field">
      <label className="label" htmlFor="tag-input">Tags</label>
      {tags.length > 0 && (
        <div className="chips">
          {tags.map((tag) => (
            <button key={tag} type="button" className="chip" aria-label={`Remove tag ${tag}`} onClick={() => onChange(tags.filter((t) => t !== tag))}>
              {tag} <XIcon aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
      <input
        id="tag-input"
        list="known-tags"
        value={draft}
        aria-describedby="tag-hint"
        onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          add(draft);
        }}
        onBlur={() => add(draft)}
      />
      <datalist id="known-tags">
        {known.filter((tag) => !tags.includes(tag)).map((tag) => <option key={tag} value={tag} />)}
      </datalist>
      <small id="tag-hint" className="muted">
        Press Enter after each one. Write “cuisine:thai” to file it under a Cuisine group.
      </small>
    </div>
  );
}
