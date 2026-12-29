import {
  canChangeRecipe,
  convertTemperaturesInText,
  groupBySection,
  languageInfo,
  localizeRecipe,
  type MeasureSystem,
  type Recipe,
  recipeLanguages,
} from "@plusyou/core";
import { MinusIcon, PlusIcon } from "@phosphor-icons/react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, api } from "../api/client.ts";
import { useUser } from "../api/session.ts";
import { HistoryPanel } from "../components/HistoryPanel.tsx";
import { IngredientList } from "../components/IngredientList.tsx";
import { LanguageSwitch } from "../components/LanguageSwitch.tsx";
import { Panel } from "../components/Panel.tsx";
import { Problem } from "../components/Problem.tsx";
import { SITE_NAME } from "../config.ts";
import { useCookingProgress } from "../lib/cooking.ts";
import { formatMinutes, isUrl } from "../lib/format.ts";
import { errorText } from "../i18n/errors.ts";
import { setRecipeLanguage, useMessages, useRecipeLanguage } from "../i18n/index.ts";
import { tagName } from "../i18n/tags.ts";
import { useAsync, useWakeLock } from "../lib/hooks.ts";
import { readStored, writeStored } from "../lib/storage.ts";
import { NotFound } from "./NotFound.tsx";

export function RecipePage() {
  const slug = useParams().slug!;
  return <LoadedRecipe key={slug} slug={slug} />;
}

function LoadedRecipe({ slug }: { slug: string }) {
  const m = useMessages();
  const { data, error, retry } = useAsync((signal) => api.getRecipe(slug, signal), [slug]);
  const user = useUser();
  // The history is an extra: if it can't be loaded, the recipe shows without it.
  const history = useAsync(async (signal) => (user ? api.getHistory(slug, signal) : null), [slug, user]);
  const historyPanel = user && history.data && (
    <HistoryPanel
      slug={slug}
      history={history.data}
      onRestored={() => {
        retry();
        history.retry();
      }}
    />
  );
  // A deleted recipe still has a history, from which it can be brought back.
  if (error instanceof ApiError && error.status === 404) return <div className="stack"><NotFound />{historyPanel}</div>;
  if (error) return <Problem error={error} onRetry={retry} />;
  if (!data) return <p className="muted">{m.loadingRecipe}</p>;
  return (
    <>
      <RecipeView key={data.updatedAt} recipe={data} canChange={user !== null && (history.data?.canChange ?? canChangeRecipe(user, null))} />
      {historyPanel}
    </>
  );
}

const SYSTEMS = [
  { id: "original", label: "asWritten" },
  { id: "metric", label: "metric" },
  { id: "us", label: "us" },
] as const satisfies { id: MeasureSystem; label: string }[];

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

function RecipeView({ recipe: stored, canChange }: { recipe: Recipe; canChange: boolean }) {
  const m = useMessages();
  const recipe = localizeRecipe(stored, useRecipeLanguage());
  const navigate = useNavigate();
  const [system, setSystem] = useMeasureSystem();
  const [keepAwake, setKeepAwake] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  useWakeLock(keepAwake);

  // Without a stated yield, the same control multiplies the recipe instead.
  const base = recipe.servings ?? 1;
  const yieldUnit = recipe.servings === null ? m.recipe.timesRecipe : (recipe.servingsUnit ?? languageInfo(recipe.language).servings);
  const step = recipe.servings === null ? 0.5 : 1;
  const [progress, setProgress] = useCookingProgress(stored);
  const yieldText = progress.yieldText ?? String(base);
  const setYieldText = (text: string) => setProgress({ yieldText: text === String(base) ? null : text });
  const wanted = Number(yieldText) > 0 ? Number(yieldText) : base;
  const adjust = (by: number) => setYieldText(String(Math.max(wanted + by, step)));

  async function remove() {
    if (!window.confirm(m.recipe.confirmDelete(recipe.title))) return;
    try {
      await api.deleteRecipe(recipe.slug);
      navigate("/");
    } catch (error) {
      setDeleteError(errorText(error, m));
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
          {recipeLanguages(stored).length > 1 && (
            <LanguageSwitch value={recipe.language} onChange={setRecipeLanguage} label={m.layout.recipeLanguage} />
          )}
          <h1>{recipe.title}</h1>
          {recipe.description && <p className="lede">{recipe.description}</p>}
          {(prepMinutes !== null || cookMinutes !== null || source || recipe.tags.length > 0) && (
            <dl className="facts">
              {prepMinutes !== null && <div><dt className="label">{m.prep}</dt><dd>{formatMinutes(prepMinutes)}</dd></div>}
              {cookMinutes !== null && <div><dt className="label">{m.cook}</dt><dd>{formatMinutes(cookMinutes)}</dd></div>}
              {source && (
                <div>
                  <dt className="label">{m.recipe.from}</dt>
                  <dd>{isUrl(source) ? <a href={source} rel="noreferrer">{new URL(source).hostname}</a> : source}</dd>
                </div>
              )}
              {recipe.tags.length > 0 && (
                <div>
                  <dt className="label">{m.tags}</dt>
                  <dd className="tag-links">
                    {recipe.tags.map((tag) => (
                      <Link key={tag} to={`/?${new URLSearchParams({ tag })}`}>{tagName(tag, m)}</Link>
                    ))}
                  </dd>
                </div>
              )}
            </dl>
          )}
          <div className="recipe-actions">
            {canChange && (
              <>
                <Link to={`/recipes/${recipe.slug}/edit`} className="link-button">{m.recipe.edit}</Link>
                <button type="button" className="link-button" onClick={remove}>{m.recipe.delete}</button>
              </>
            )}
            <button type="button" className="link-button" onClick={() => window.print()}>{m.recipe.print}</button>
            {"wakeLock" in navigator && (
              <label className="toggle">
                <input type="checkbox" checked={keepAwake} onChange={(e) => setKeepAwake(e.target.checked)} />
                {m.recipe.keepScreenOn}
              </label>
            )}
          </div>
          {deleteError && <p className="error" role="alert">{deleteError}</p>}
        </div>
        {recipe.imageUrl && <img src={recipe.imageUrl} alt="" />}
      </header>

      <div className="recipe-body">
        {/* Pinned beside the method only when short enough to fit on screen. */}
        <Panel title={m.ingredients} className={`ingredients-panel ${recipe.ingredients.length <= 12 ? "pinned" : ""}`}>
          <div className="panel-body measure-controls">
            <div className="stepper">
              <button type="button" aria-label={m.recipe.makeLess} disabled={wanted <= step} onClick={() => adjust(-step)}><MinusIcon /></button>
              <input
                type="number"
                min="0"
                step="any"
                aria-label={recipe.servings === null ? m.recipe.multiplyBy : m.recipe.numberOf(yieldUnit)}
                value={yieldText}
                onChange={(e) => setYieldText(e.target.value)}
                onBlur={() => setYieldText(String(wanted))}
              />
              <button type="button" aria-label={m.recipe.makeMore} onClick={() => adjust(step)}><PlusIcon /></button>
              <span>{yieldUnit}</span>
              {wanted !== base && <button type="button" className="link-button" onClick={() => setYieldText(String(base))}>{m.recipe.reset}</button>}
            </div>
            <div className="segmented" role="group" aria-label={m.recipe.measurements}>
              {SYSTEMS.map(({ id, label }) => (
                <button key={id} type="button" aria-pressed={system === id} onClick={() => setSystem(id)}>{m.recipe[label]}</button>
              ))}
            </div>
          </div>
          {recipe.ingredients.length ? (
            <IngredientList ticked={progress.ticked} onTick={(ticked) => setProgress({ ticked })} ingredients={recipe.ingredients} factor={wanted / base} system={system} language={recipe.language} />
          ) : (
            <p className="panel-body muted">{m.recipe.noIngredients}</p>
          )}
        </Panel>

        <div className="stack">
          <Panel title={m.method} className="method">
            {recipe.steps.length === 0 && <p className="panel-body muted">{m.recipe.noSteps}</p>}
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
            <Panel title={m.notes}>
              <p className="panel-body prose">{convertTemperaturesInText(recipe.notes, system)}</p>
            </Panel>
          )}
        </div>
      </div>
    </article>
  );
}
