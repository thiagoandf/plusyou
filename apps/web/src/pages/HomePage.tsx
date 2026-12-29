import { localizeSummary } from "@plusyou/core";
import { Link, useSearchParams } from "react-router";
import { api } from "../api/client.ts";
import { useUser } from "../api/session.ts";
import { LanguageSwitch } from "../components/LanguageSwitch.tsx";
import { Panel } from "../components/Panel.tsx";
import { Problem } from "../components/Problem.tsx";
import { RecipeIndex } from "../components/RecipeIndex.tsx";
import { TagFilter } from "../components/TagFilter.tsx";
import { SITE_NAME } from "../config.ts";
import { setRecipeLanguage, useMessages, useRecipeLanguage } from "../i18n/index.ts";
import { useAsync, useDebounced } from "../lib/hooks.ts";

export function HomePage() {
  const user = useUser();
  const language = useRecipeLanguage();
  const m = useMessages();
  // Filters live in the URL, so a filtered list can be bookmarked and Back works.
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const selected = params.getAll("tag");
  const settledQuery = useDebounced(query, 200);

  const recipes = useAsync(
    (signal) => api.listRecipes({ query: settledQuery, tags: selected }, signal),
    [settledQuery, selected.join("\n")],
  );
  const tags = useAsync(api.listTags, []);

  const update = (next: { query?: string; tags?: string[] }, replace = false) => {
    const result = new URLSearchParams((next.tags ?? selected).map((tag) => ["tag", tag]));
    const q = next.query ?? query;
    if (q) result.set("q", q);
    setParams(result, { replace, preventScrollReset: true });
  };

  const filtered = Boolean(query || selected.length);
  const list = recipes.data
    ?.map((recipe) => localizeSummary(recipe, language))
    .sort((a, b) => a.title.localeCompare(b.title, language));

  return (
    <div className="split">
      <title>{SITE_NAME}</title>
      <Panel title={m.home.find} className="find">
        <div className="panel-body">
          <input
            type="search"
            aria-label={m.home.search}
            placeholder={m.home.searchPlaceholder}
            value={query}
            onChange={(e) => update({ query: e.target.value }, true)}
          />
          <div className="field">
            <span>{m.layout.recipeLanguage}</span>
            <LanguageSwitch value={language} onChange={setRecipeLanguage} label={m.layout.recipeLanguage} />
          </div>
          <TagFilter tags={tags.data ?? []} selected={selected} onChange={(next) => update({ tags: next })} />
        </div>
      </Panel>
      <div aria-busy={recipes.loading}>
        {recipes.error && <Problem error={recipes.error} onRetry={recipes.retry} />}
        {!list && recipes.loading && <p className="muted">{m.loadingRecipes}</p>}
        {list && list.length > 0 && (
          <Panel title={m.home.recipes} level="h1" hint={filtered ? m.home.found(list.length) : list.length} className="index">
            <RecipeIndex recipes={list} />
          </Panel>
        )}
        {list?.length === 0 && (
          <div className="empty">
            {filtered ? (
              <>
                <p>{m.home.noMatch}</p>
                <button type="button" className="button" onClick={() => update({ query: "", tags: [] })}>{m.home.clearFilters}</button>
              </>
            ) : (
              <>
                <p>{m.home.empty}</p>
                {user ? <Link to="/new" className="button">{m.home.addFirst}</Link> : <p className="muted">{m.home.signInToAdd}</p>}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
