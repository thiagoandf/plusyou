import { splitTag, type TagCount } from "@plusyou/core";
import { useState } from "react";

function groupTags(tags: TagCount[]) {
  const groups = new Map<string, { tag: string; name: string; count: number }[]>();
  for (const { tag, count } of tags) {
    const { group, name } = splitTag(tag);
    const key = group ?? "";
    groups.set(key, [...(groups.get(key) ?? []), { tag, name, count }]);
  }
  // Named groups first, loose tags last.
  return [...groups].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
}

export function TagFilter({ tags, selected, onChange }: {
  tags: TagCount[];
  selected: string[];
  onChange: (tags: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  // Keep selected tags visible even if no recipe uses them any more, so they can be cleared.
  const missing = selected.filter((tag) => !tags.some((known) => known.tag === tag));
  const all = [...tags, ...missing.map((tag) => ({ tag, count: 0 }))];
  if (!all.length) return null;
  const groups = groupTags(all);

  return (
    <>
      <button type="button" className="button tag-filter-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide tags" : "Filter by tag"}{selected.length > 0 && ` (${selected.length})`}
      </button>
      <div className={open ? "tag-groups open" : "tag-groups"}>
        {groups.map(([group, items]) => (
          <section key={group}>
            <h3 className="label">{group || (groups.length > 1 ? "other" : "tags")}</h3>
            {items.map(({ tag, name, count }) => {
              const active = selected.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  className="tag-row"
                  aria-pressed={active}
                  onClick={() => onChange(active ? selected.filter((t) => t !== tag) : [...selected, tag])}
                >
                  <span>{name}</span> <small>{count}</small>
                </button>
              );
            })}
          </section>
        ))}
        {selected.length > 0 && (
          <button type="button" className="link-button" onClick={() => onChange([])}>Clear tags</button>
        )}
      </div>
    </>
  );
}
