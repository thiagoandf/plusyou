import { languageInfo, type RecipeChange } from "@plusyou/core";
import { useMessages } from "../i18n/index.ts";
import { fieldName } from "../lib/recipe-form.ts";

/** What an edit took out and put in, field by field. */
export function ChangeList({ changes }: { changes: RecipeChange[] }) {
  const m = useMessages();
  return (
    <dl className="changes">
      {changes.map(({ field, language, removed, added }) => (
        <div key={`${field} ${language}`}>
          <dt className="label">{fieldName(field, m)}{language && ` · ${languageInfo(language).label}`}</dt>
          <dd lang={language}>
            {removed.length + added.length === 0 && <p className="muted">{m.log.reordered}</p>}
            {removed.map((line, index) => <del key={index}>{line}</del>)}
            {added.map((line, index) => <ins key={index}>{line}</ins>)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
