import { type Language, languageInfo, parseIngredientList, parseStepList, RECIPE_UNITS, type Recipe, recipeChanges, type RecipeInput, recipeInput } from "@plusyou/core";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { ApiError, api } from "../api/client.ts";
import { setSession } from "../api/session.ts";
import { errorText, explainIssue } from "../i18n/errors.ts";
import { useMessages } from "../i18n/index.ts";
import {
  anyText,
  blankIngredient,
  blankStep,
  describePath,
  type FormState,
  type IngredientRow,
  ingredientRows,
  removeLanguage,
  type StepRow,
  stepRows,
  toFormState,
  type Texts,
  toRecipeInput,
  writtenLanguages,
} from "../lib/recipe-form.ts";
import { ChangeList } from "./ChangeList.tsx";
import { LanguageSwitch } from "./LanguageSwitch.tsx";
import { Panel } from "./Panel.tsx";
import { RowList } from "./RowList.tsx";
import { SignInDialog } from "./SignInDialog.tsx";
import { TagInput } from "./TagInput.tsx";
import { UnitOptions } from "./UnitOptions.tsx";

type PlainField = "source" | "imageUrl" | "servings" | "prepMinutes" | "cookMinutes";
type TranslatedField = "title" | "description" | "servingsUnit" | "notes";

export function RecipeForm({ recipe, initialLanguage, knownTags, onSave, onSaved, onCancel }: {
  recipe?: Recipe;
  initialLanguage: Language;
  knownTags: string[];
  /** `version` is the updatedAt of the version being replaced. */
  onSave: (input: RecipeInput, version?: string) => Promise<Recipe>;
  onSaved: (recipe: Recipe) => void;
  onCancel: () => void;
}) {
  const m = useMessages();
  const [form, setForm] = useState(() => toFormState(recipe, initialLanguage));
  const [language, setLanguage] = useState(initialLanguage);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  // What the recipe became while it was being edited here; null when it was deleted.
  const [conflict, setConflict] = useState<{ current: Recipe | null } | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const errorBox = useRef<HTMLDivElement>(null);
  const saved = useRef(false);

  const change = (changes: Partial<FormState>) => {
    setForm((current) => ({ ...current, ...changes }));
    setDirty(true);
  };
  const bind = (name: PlainField) => ({
    value: form[name],
    onChange: (event: { target: { value: string } }) => change({ [name]: event.target.value }),
  });
  /** Edits a text in the current language, hinting at what it says in another. */
  const bindTexts = (texts: Texts, onChange: (texts: Texts) => void, placeholder = "") => ({
    lang: language,
    value: texts[language] ?? "",
    placeholder: anyText(texts) || placeholder,
    onChange: (event: { target: { value: string } }) => onChange({ ...texts, [language]: event.target.value }),
  });
  const bindTranslated = (name: TranslatedField, placeholder?: string) =>
    bindTexts(form[name], (texts) => change({ [name]: texts }), placeholder);

  const written = writtenLanguages(form);
  const other = written.find((id) => id !== language);
  function chooseLanguage(next: Language) {
    setLanguage(next);
    // Until something is written, the chosen language is the one the recipe will be in.
    if (written.length === 0) setForm((current) => ({ ...current, language: next }));
  }
  function removeCurrentLanguage() {
    if (!other || !window.confirm(m.form.confirmRemoveLanguage(languageInfo(language).label))) return;
    setForm(removeLanguage(form, language, other));
    setDirty(true);
    setLanguage(other);
  }

  const blocker = useBlocker(() => dirty && !saved.current);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm(m.form.confirmLeave)) blocker.proceed();
    else blocker.reset();
  }, [blocker]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (errors.length || conflict) errorBox.current?.focus();
  }, [errors, conflict]);

  function submit(event: FormEvent) {
    event.preventDefault();
    void save(recipe?.updatedAt);
  }

  async function save(version: string | undefined) {
    const input = toRecipeInput(form);
    const check = recipeInput.safeParse(input);
    if (!check.success) {
      setErrors(check.error.issues.map((issue) => `${describePath(issue.path.join("."), m)}: ${explainIssue(issue, m)}`));
      return;
    }
    setErrors([]);
    setConflict(null);
    setSaving(true);
    try {
      const result = await onSave(input, version);
      saved.current = true;
      onSaved(result);
    } catch (error) {
      if (recipe && error instanceof ApiError && error.status === 412) {
        try {
          setConflict({ current: await api.getRecipeToEdit(recipe.slug).catch((problem) => {
            if (problem instanceof ApiError && problem.status === 404) return null;
            throw problem;
          }) });
        } catch (problem) {
          setErrors([errorText(problem, m)]);
        }
        setSaving(false);
        return;
      }
      setSaving(false);
      if (error instanceof ApiError && error.status === 401) {
        setSession(null);
        setSigningIn(true);
        setErrors([m.form.signedOut]);
      } else {
        // The form was checked above, so the server only finds more when its rules are newer.
        const issues = error instanceof ApiError ? error.issues : [];
        setErrors(issues.length ? issues.map(({ path, message }) => `${describePath(path, m)}: ${message}`) : [errorText(error, m)]);
      }
    }
  }

  const enterAdds = (addBelow: () => void) => (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    addBelow();
  };

  return (
    <>
      <form className="recipe-form" onSubmit={submit}>
        {errors.length > 0 && (
          <div className="error-box" role="alert" tabIndex={-1} ref={errorBox}>
            <p>{m.form.notSaved}</p>
            <ul>{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
          </div>
        )}

        {conflict && (
          <div className="error-box" role="alert" tabIndex={-1} ref={errorBox}>
            <p>{conflict.current ? m.form.conflict : m.form.conflictDeleted}</p>
            {conflict.current && <ChangeList changes={recipeChanges(recipe ?? null, conflict.current)} />}
            <p className="hint">{conflict.current ? m.form.conflictHint : m.form.conflictDeletedHint}</p>
            <button type="button" className="button" disabled={saving} onClick={() => save(conflict.current?.updatedAt)}>
              {m.form.saveAnyway}
            </button>
          </div>
        )}

        <div className="form-language">
          <LanguageSwitch value={language} onChange={chooseLanguage} label={m.form.writeIn} />
          <p className="muted">
            {other
              ? m.form.untranslated(languageInfo(other).label)
              : m.form.addLanguage}
          </p>
          {other && written.includes(language) && (
            <button type="button" className="link-button" onClick={removeCurrentLanguage}>{m.form.removeLanguage(languageInfo(language).label)}</button>
          )}
        </div>

        <Panel title={m.form.about}>
        <div className="panel-body">
        <label className="field title-field"><span>{m.form.title}</span><input maxLength={200} {...bindTranslated("title")} /></label>
        <label className="field"><span>{m.form.description}</span><textarea rows={2} {...bindTranslated("description")} /></label>

        <div className="field-row">
          <label className="field"><span>{m.form.yield}</span><input type="number" min="0.1" step="any" placeholder="4" {...bind("servings")} /></label>
          <label className="field"><span>{m.form.yieldUnit}</span><input {...bindTranslated("servingsUnit", languageInfo(language).servings)} /></label>
          <label className="field"><span>{m.form.prepMinutes}</span><input type="number" min="0" step="1" {...bind("prepMinutes")} /></label>
          <label className="field"><span>{m.form.cookMinutes}</span><input type="number" min="0" step="1" {...bind("cookMinutes")} /></label>
        </div>

        <TagInput tags={form.tags} known={knownTags} onChange={(tags) => change({ tags })} />
        <label className="field"><span>{m.form.source}</span><input placeholder={m.form.sourcePlaceholder} {...bind("source")} /></label>
        <label className="field"><span>{m.form.photoLink}</span><input type="url" placeholder="https://" {...bind("imageUrl")} /></label>
        </div>
        </Panel>

        <Panel title={m.ingredients}>
          <div className="panel-body">
          <RowList<IngredientRow>
            language={language}
            rows={form.ingredients}
            onChange={(ingredients) => change({ ingredients })}
            kind="ingredient"
            blank={blankIngredient}
            parse={(text) => ingredientRows(parseIngredientList(text), language)}
          >
            {(row, update, { autoFocus, addBelow }) => (
              <div className="ingredient-fields" onKeyDown={enterAdds(addBelow)}>
                <input aria-label={m.form.amount} placeholder={m.form.amountPlaceholder} autoFocus={autoFocus} value={row.quantity} onChange={(e) => update({ quantity: e.target.value })} />
                <select aria-label={m.form.unit} value={row.unit} onChange={(e) => update({ unit: e.target.value })}>
                  <option value="">{m.form.noUnit}</option>
                  <UnitOptions units={RECIPE_UNITS} language={language} />
                </select>
                <input aria-label={m.form.ingredient} {...bindTexts(row.name, (name) => update({ name }), m.form.ingredientPlaceholder)} />
                <input aria-label={m.form.note} {...bindTexts(row.note, (note) => update({ note }), m.form.notePlaceholder)} />
              </div>
            )}
          </RowList>
        </div>
        </Panel>

        <Panel title={m.method}>
          <div className="panel-body">
          <RowList<StepRow>
            language={language}
            rows={form.steps}
            onChange={(steps) => change({ steps })}
            kind="step"
            blank={blankStep}
            parse={(text) => stepRows(parseStepList(text), language)}
          >
            {(row, update, { autoFocus }) => (
              <textarea aria-label={m.form.step} rows={2} autoFocus={autoFocus} {...bindTexts(row.text, (text) => update({ text }))} />
            )}
          </RowList>
        </div>
        </Panel>

        <Panel title={m.notes}>
          <div className="panel-body"><textarea aria-label={m.notes} rows={4} {...bindTranslated("notes")} /></div>
        </Panel>

        <div className="actions form-actions">
          <button type="button" className="button" onClick={onCancel}>{m.cancel}</button>
          <button type="submit" className="button primary" disabled={saving}>{saving ? m.form.saving : m.form.save}</button>
        </div>
      </form>
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}
    </>
  );
}
