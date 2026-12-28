import { type Language, languageInfo, parseIngredientList, parseStepList, RECIPE_UNITS, type Recipe, type RecipeInput, recipeInput } from "@plusyou/core";
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useBlocker } from "react-router";
import { ApiError } from "../api/client.ts";
import { setToken } from "../api/session.ts";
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
  onSave: (input: RecipeInput) => Promise<Recipe>;
  onSaved: (recipe: Recipe) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(() => toFormState(recipe, initialLanguage));
  const [language, setLanguage] = useState(initialLanguage);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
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
    if (!other || !window.confirm(`Remove the ${languageInfo(language).label} text from this recipe?`)) return;
    setForm(removeLanguage(form, language, other));
    setDirty(true);
    setLanguage(other);
  }

  const blocker = useBlocker(() => dirty && !saved.current);
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (window.confirm("Leave without saving? Your changes will be lost.")) blocker.proceed();
    else blocker.reset();
  }, [blocker]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (errors.length) errorBox.current?.focus();
  }, [errors]);

  const explain = (issues: { path: string; message: string }[]) =>
    issues.map(({ path, message }) => (path ? `${describePath(path)}: ${message}` : message));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input = toRecipeInput(form);
    const check = recipeInput.safeParse(input);
    if (!check.success) {
      setErrors(explain(check.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }))));
      return;
    }
    setErrors([]);
    setSaving(true);
    try {
      const result = await onSave(input);
      saved.current = true;
      onSaved(result);
    } catch (error) {
      setSaving(false);
      if (error instanceof ApiError && error.status === 401) {
        setToken(null);
        setSigningIn(true);
        setErrors(["You're signed out. Sign in, then save again. Nothing you typed is lost."]);
      } else {
        const issues = error instanceof ApiError ? explain(error.issues) : [];
        setErrors(issues.length ? issues : [(error as Error).message]);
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
            <p>The recipe wasn't saved.</p>
            <ul>{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>
          </div>
        )}

        <div className="form-language">
          <LanguageSwitch value={language} onChange={chooseLanguage} label="Write in" />
          <p className="muted">
            {other
              ? `Untranslated fields show the ${languageInfo(other).label} text in grey. Amounts, times and tags are shared.`
              : "Switch to add the recipe in another language. Amounts, times and tags are shared."}
          </p>
          {other && written.includes(language) && (
            <button type="button" className="link-button" onClick={removeCurrentLanguage}>Remove {languageInfo(language).label}</button>
          )}
        </div>

        <Panel title="About">
        <div className="panel-body">
        <label className="field title-field"><span>Title</span><input maxLength={200} {...bindTranslated("title")} /></label>
        <label className="field"><span>Description</span><textarea rows={2} {...bindTranslated("description")} /></label>

        <div className="field-row">
          <label className="field"><span>Yield</span><input type="number" min="0.1" step="any" placeholder="4" {...bind("servings")} /></label>
          <label className="field"><span>Yield unit</span><input {...bindTranslated("servingsUnit", languageInfo(language).servings)} /></label>
          <label className="field"><span>Prep, minutes</span><input type="number" min="0" step="1" {...bind("prepMinutes")} /></label>
          <label className="field"><span>Cook, minutes</span><input type="number" min="0" step="1" {...bind("cookMinutes")} /></label>
        </div>

        <TagInput tags={form.tags} known={knownTags} onChange={(tags) => change({ tags })} />
        <label className="field"><span>Source</span><input placeholder="a link, a book, or whose recipe it is" {...bind("source")} /></label>
        <label className="field"><span>Photo link</span><input type="url" placeholder="https://" {...bind("imageUrl")} /></label>
        </div>
        </Panel>

        <Panel title="Ingredients">
          <div className="panel-body">
          <RowList<IngredientRow>
            language={language}
            rows={form.ingredients}
            onChange={(ingredients) => change({ ingredients })}
            itemName="ingredient"
            blank={blankIngredient}
            parse={(text) => ingredientRows(parseIngredientList(text), language)}
            pasteHint="One ingredient per line, like “2 cups flour, sifted”. End a line with “:” to start a section."
          >
            {(row, update, { autoFocus, addBelow }) => (
              <div className="ingredient-fields" onKeyDown={enterAdds(addBelow)}>
                <input aria-label="Amount" placeholder="amount" autoFocus={autoFocus} value={row.quantity} onChange={(e) => update({ quantity: e.target.value })} />
                <select aria-label="Unit" value={row.unit} onChange={(e) => update({ unit: e.target.value })}>
                  <option value="">no unit</option>
                  <UnitOptions units={RECIPE_UNITS} language={language} />
                </select>
                <input aria-label="Ingredient" {...bindTexts(row.name, (name) => update({ name }), "ingredient")} />
                <input aria-label="Note" {...bindTexts(row.note, (note) => update({ note }), "note")} />
              </div>
            )}
          </RowList>
        </div>
        </Panel>

        <Panel title="Method">
          <div className="panel-body">
          <RowList<StepRow>
            language={language}
            rows={form.steps}
            onChange={(steps) => change({ steps })}
            itemName="step"
            blank={blankStep}
            parse={(text) => stepRows(parseStepList(text), language)}
            pasteHint="One step per line. Numbers at the start are removed."
          >
            {(row, update, { autoFocus }) => (
              <textarea aria-label="Step" rows={2} autoFocus={autoFocus} {...bindTexts(row.text, (text) => update({ text }))} />
            )}
          </RowList>
        </div>
        </Panel>

        <Panel title="Notes">
          <div className="panel-body"><textarea aria-label="Notes" rows={4} {...bindTranslated("notes")} /></div>
        </Panel>

        <div className="actions form-actions">
          <button type="button" className="button" onClick={onCancel}>Cancel</button>
          <button type="submit" className="button primary" disabled={saving}>{saving ? "Saving…" : "Save recipe"}</button>
        </div>
      </form>
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}
    </>
  );
}
