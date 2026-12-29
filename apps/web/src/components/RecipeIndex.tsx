import { languageInfo, type RecipeSummary } from "@plusyou/core";
import { Link } from "react-router";
import { useMessages } from "../i18n/index.ts";
import { tagName } from "../i18n/tags.ts";
import { formatMinutes } from "../lib/format.ts";

const totalTime = (recipe: RecipeSummary) => (recipe.prepMinutes ?? 0) + (recipe.cookMinutes ?? 0);

/** Prep and cook time, drawn to the same scale down the whole list. */
function TimeBar({ recipe, longest }: { recipe: RecipeSummary; longest: number }) {
  const total = totalTime(recipe);
  if (!total) return <span className="time" />;
  const width = (minutes: number | null) => ({ width: `${((minutes ?? 0) / longest) * 100}%` });
  return (
    <span className="time">
      <span>{formatMinutes(total)}</span>
      <span className="time-bar" aria-hidden="true">
        <i className="prep" style={width(recipe.prepMinutes)} />
        <i className="cook" style={width(recipe.cookMinutes)} />
      </span>
    </span>
  );
}

/** The list of recipes. Columns nobody has filled in are left out. */
export function RecipeIndex({ recipes }: { recipes: RecipeSummary[] }) {
  const m = useMessages();
  const hasTime = recipes.some((recipe) => totalTime(recipe) > 0);
  const hasYield = recipes.some((recipe) => recipe.servings !== null);
  const longest = Math.max(...recipes.map(totalTime), 1);
  return (
    <div className={`${hasTime ? "" : "no-time"} ${hasYield ? "" : "no-yield"}`}>
      <div className="index-row index-head" aria-hidden="true">
        <span>{m.home.name}</span>
        <span>{m.tags}</span>
        {hasTime && <span className="legend"><i className="prep" />{m.prep} <i className="cook" />{m.cook}</span>}
        {hasYield && <span>{m.home.makes}</span>}
      </div>
      <ul>
        {recipes.map((recipe) => (
          <li key={recipe.slug} lang={recipe.language} className="index-row">
            <span className="index-name">
              <Link to={`/recipes/${recipe.slug}`}>{recipe.title}</Link>
              {recipe.description && <small>{recipe.description}</small>}
            </span>
            <span className="index-tags">{recipe.tags.map((tag) => tagName(tag, m)).join(", ")}</span>
            {hasTime && <TimeBar recipe={recipe} longest={longest} />}
            {hasYield && <span className="index-yield">
              {recipe.servings !== null && <>{recipe.servings} <small>{recipe.servingsUnit ?? languageInfo(recipe.language).servings}</small></>}
            </span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
