import {
  convertTemperaturesInText,
  groupBySection,
  languageInfo,
  localizeRecipe,
  type MeasureSystem,
  type Recipe,
  recipeLanguages,
  splitTag,
} from "@plusyou/core";
import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, api } from "../api/client.ts";
import { useCanEdit } from "../api/session.ts";
import { IngredientList } from "../components/IngredientList.tsx";
import { LanguageSwitch } from "../components/LanguageSwitch.tsx";
import { Panel } from "../components/Panel.tsx";
import { Problem } from "../components/Problem.tsx";
import { SITE_NAME } from "../config.ts";
import { formatMinutes, isUrl } from "../lib/format.ts";
import { useAsync, usePreferredLanguage, useWakeLock } from "../lib/hooks.ts";
import { readStored, writeStored } from "../lib/storage.ts";
import { NotFound } from "./NotFound.tsx";

export function RecipePage() {
  const slug = useParams().slug!;
  return <LoadedRecipe key={slug} slug={slug} />;
}

function LoadedRecipe({ slug }: { slug: string }) {
  const { data, error, retry } = useAsync((signal) => api.getRecipe(slug, signal), [slug]);
  if (error instanceof ApiError && error.status === 404) return <NotFound />;
  if (error) return <Problem error={error} onRetry={retry} />;
  if (!data) return <p className="muted">Loading recipe…</p>;
  return <RecipeView recipe={data} />;
}

const SYSTEMS: { id: MeasureSystem; label: string }[] = [
  { id: "original", label: "As written" },
  { id: "metric", label: "Metric" },
  { id: "us", label: "US" },
];

function useMeasureSystem() {
  const [system, setSystem] = useState<MeasureSystem>(
    () => SYSTEMS.find(({ id }) => id === readStored("measure-system"))?.id ?? "original",
  );
  const choose = (next: MeasureSystem) => {
    setSystem(next);
    writeStored("measure-system", next);
  };
  return [system, choose] as const;
}

function RecipeView({ recipe: stored }: { recipe: Recipe }) {
  const [preferred, setLanguage] = usePreferredLanguage();
  const recipe = localizeRecipe(stored, preferred);
  const languages = recipeLanguages(stored);
  const canEdit = useCanEdit();
  const navigate = useNavigate();
  const [system, setSystem] = useMeasureSystem();
  const [keepAwake, setKeepAwake] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  useWakeLock(keepAwake);

  // Without a stated yield, the same control multiplies the recipe instead.
  const base = recipe.servings ?? 1;
  const yieldUnit = recipe.servings === null ? "× recipe" : (recipe.servingsUnit ?? languageInfo(recipe.language).servings);
  const step = recipe.servings === null ? 0.5 : 1;
  const [yieldText, setYieldText] = useState(String(base));
  const wanted = Number(yieldText) > 0 ? Number(yieldText) : base;
  const adjust = (by: number) => setYieldText(String(Math.max(wanted + by, step)));

  async function remove() {
    if (!window.confirm(`Delete “${recipe.title}”? This can't be undone.`)) return;
    try {
      await api.deleteRecipe(recipe.slug);
      navigate("/");
    } catch (error) {
      const expired = error instanceof ApiError && error.status === 401;
      setDeleteError(expired ? "Your edit token no longer works. Sign out, then sign in again." : (error as Error).message);
    }
  }

  // Numbering continues across sections.
  let stepsBefore = 0;
  const stepGroups = groupBySection(recipe.steps).map((group) => {
    const first = stepsBefore + 1;
    stepsBefore += group.items.length;
    return { ...group, first };
  });
  const { prepMinutes, cookMinutes, source } = recipe;
  return (
    <article className="recipe" lang={recipe.language}>
      <title>{`${recipe.title} · ${SITE_NAME}`}</title>
      <header className="recipe-head">
        <div>
          {languages.length > 1 && <LanguageSwitch value={recipe.language} onChange={setLanguage} available={languages} />}
          <h1>{recipe.title}</h1>
          {recipe.description && <p className="lede">{recipe.description}</p>}
          {(prepMinutes !== null || cookMinutes !== null || source || recipe.tags.length > 0) && (
            <dl className="facts">
              {prepMinutes !== null && <div><dt className="label">Prep</dt><dd>{formatMinutes(prepMinutes)}</dd></div>}
              {cookMinutes !== null && <div><dt className="label">Cook</dt><dd>{formatMinutes(cookMinutes)}</dd></div>}
              {source && (
                <div>
                  <dt className="label">From</dt>
                  <dd>{isUrl(source) ? <a href={source} rel="noreferrer">{new URL(source).hostname}</a> : source}</dd>
                </div>
              )}
              {recipe.tags.length > 0 && (
                <div>
                  <dt className="label">Tags</dt>
                  <dd className="tag-links">
                    {recipe.tags.map((tag) => (
                      <Link key={tag} to={`/?${new URLSearchParams({ tag })}`}>{splitTag(tag).name}</Link>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          )}
          <div className="recipe-actions">
            {canEdit && (
              <>
                <Link to={`/recipes/${recipe.slug}/edit`} className="link-button">Edit</Link>
                <button type="button" className="link-button" onClick={remove}>Delete</button>
              </>
            )}
            <button type="button" className="link-button" onClick={() => window.print()}>Print</button>
            {"wakeLock" in navigator && (
              <label className="toggle">
                <input type="checkbox" checked={keepAwake} onChange={(e) => setKeepAwake(e.target.checked)} />
                Keep screen on
              </label>
            )}
          </div>
          {deleteError && <p className="error" role="alert">{deleteError}</p>}
        </div>
        {recipe.imageUrl && <img src={recipe.imageUrl} alt="" />}
      </header>

      <div className="recipe-body">
        {/* Pinned beside the method only when short enough to fit on screen. */}
        <Panel title="Ingredients" className={`ingredients-panel ${recipe.ingredients.length <= 12 ? "pinned" : ""}`}>
          <div className="panel-body measure-controls">
            <div className="stepper">
              <button type="button" aria-label="Make less" disabled={wanted <= step} onClick={() => adjust(-step)}><MinusIcon /></button>
              <input
                type="number"
                min="0"
                step="any"
                aria-label={recipe.servings === null ? "Multiply recipe by" : `Number of ${yieldUnit}`}
                value={yieldText}
                onChange={(e) => setYieldText(e.target.value)}
                onBlur={() => setYieldText(String(wanted))}
              />
              <button type="button" aria-label="Make more" onClick={() => adjust(step)}><PlusIcon /></button>
              <span>{yieldUnit}</span>
              {wanted !== base && <button type="button" className="link-button" onClick={() => setYieldText(String(base))}>Reset</button>}
            </div>
            <div className="segmented" role="group" aria-label="Measurements">
              {SYSTEMS.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={system === id} onClick={() => setSystem(id)}>{label}</button>
              ))}
            </div>
          </div>
          {recipe.ingredients.length ? (
            <IngredientList ingredients={recipe.ingredients} factor={wanted / base} system={system} language={recipe.language} />
          ) : (
            <p className="panel-body muted">No ingredients listed.</p>
          )}
        </Panel>

        <div className="stack">
          <Panel title="Method" className="method">
            {recipe.steps.length === 0 && <p className="panel-body muted">No steps listed.</p>}
            {stepGroups.map((group) => (
              <section key={group.first}>
                {group.section && <h3 className="section-title">{group.section}</h3>}
                <ol start={group.first}>
                  {group.items.map((item, index) => (
                    <li key={index}>
                      <span className="step-number" aria-hidden="true">{group.first + index}</span>
                      <p>{convertTemperaturesInText(item.text, system)}</p>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </Panel>
          {recipe.notes && (
            <Panel title="Notes">
              <p className="panel-body prose">{convertTemperaturesInText(recipe.notes, system)}</p>
            </Panel>
          )}
        </div>
      </div>
    </article>
  );
}
