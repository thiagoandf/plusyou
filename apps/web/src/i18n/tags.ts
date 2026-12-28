import { splitTag } from "@plusyou/core";
import type { Messages } from "./index.ts";

/** What to show for a tag, without its group: "meal:dessert" is "dessert" or "sobremesa". */
export function tagName(tag: string, m: Messages): string {
  const { name } = splitTag(tag);
  return m.tagNames[name] ?? name;
}

export const groupName = (group: string, m: Messages) => m.tagNames[group] ?? group;
