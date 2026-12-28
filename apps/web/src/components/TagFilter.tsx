import { splitTag, type TagCount } from "@plusyou/core";
import { useState } from "react";
import { type Messages, useMessages } from "../i18n/index.ts";
import { groupName, tagName } from "../i18n/tags.ts";

function groupTags(tags: TagCount[], m: Messages) {
  const groups = new Map<string, { tag: string; name: string; count: number }[]>();
  for (const { tag, count } of tags) {
    const { group } = splitTag(tag);
    const key = group === null ? "" : groupName(group, m);
    groups.set(key, [...(groups.get(key) ?? []), { tag, name: tagName(tag, m), count }]);
  }
  // Named groups first, loose tags last.
  return [...groups].sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));
}

export function TagFilter({ tags, selected, onChange }: {
  tags: TagCount[];
  selected: string[];
  onChange: (tags: string[]) => void;
}) {
  const m = useMessages();
  const [open, setOpen] = useState(false);
  // Keep selected tags visible even if no recipe uses them any more, so they can be cleared.
  const missing = selected.filter((tag) => !tags.some((known) => known.tag === tag));
  const all = [...tags, ...missing.map((tag) => ({ tag, count: 0 }))];
  if (!all.length) return null;
  const groups = groupTags(all, m);

  return (
    <>
      <button type="button" className="button tag-filter-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? m.home.hideTags : m.home.filterByTag}{selected.length > 0 && ` (${selected.length})`}
      </button>
      <div className={open ? "tag-groups open" : "tag-groups"}>
        {groups.map(([group, items]) => (
          <section key={group}>
            <h3 className="label">{group || (groups.length > 1 ? m.home.otherTags : m.tags)}</h3>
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
          <button type="button" className="link-button" onClick={() => onChange([])}>{m.home.clearTags}</button>
        )}
      </div>
    </>
  );
}
