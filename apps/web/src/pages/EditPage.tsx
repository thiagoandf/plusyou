import { localizeSummary } from "@plusyou/core";
import { useNavigate, useParams } from "react-router";
import { ApiError, api } from "../api/client.ts";
import { Problem } from "../components/Problem.tsx";
import { RecipeForm } from "../components/RecipeForm.tsx";
import { useMessages, useRecipeLanguage } from "../i18n/index.ts";
import { useAsync } from "../lib/hooks.ts";
import { NotFound } from "./NotFound.tsx";

/** Creates a recipe at /new, or edits the one named in the URL. */
export function EditPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const recipe = useAsync(async (signal) => (slug ? await api.getRecipeToEdit(slug, signal) : null), [slug]);
  const language = useRecipeLanguage();
  const m = useMessages();
  const tags = useAsync(api.listTags, []);

  if (recipe.error instanceof ApiError && recipe.error.status === 404) return <NotFound />;
  if (recipe.error) return <Problem error={recipe.error} onRetry={recipe.retry} />;
  if (recipe.data === undefined) return <p className="muted">{m.loadingRecipe}</p>;

  const heading = recipe.data ? m.form.editHeading(localizeSummary(recipe.data, language).title) : m.form.addHeading;
  return (
    <div className="edit">
      <title>{heading}</title>
      <h1>{heading}</h1>
      <RecipeForm
        key={slug ?? "new"}
        recipe={recipe.data ?? undefined}
        initialLanguage={language}
        knownTags={(tags.data ?? []).map(({ tag }) => tag)}
        onSave={(input) => (slug ? api.replaceRecipe(slug, input) : api.createRecipe(input))}
        onSaved={(saved) => navigate(`/recipes/${saved.slug}`, { replace: true })}
        onCancel={() => navigate(slug ? `/recipes/${slug}` : "/")}
      />
    </div>
  );
}
