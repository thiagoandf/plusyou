import { localizeSummary } from "@plusyou/core";
import { useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { ApiError, api } from "../api/client.ts";
import { useUser } from "../api/session.ts";
import { Problem } from "../components/Problem.tsx";
import { RecipeForm } from "../components/RecipeForm.tsx";
import { SignInDialog } from "../components/SignInDialog.tsx";
import { useMessages, useRecipeLanguage } from "../i18n/index.ts";
import { useAsync } from "../lib/hooks.ts";
import { NotFound } from "./NotFound.tsx";

/** Asks for a code first, so nobody fills in a form they can't save. */
export function EditPage() {
  const m = useMessages();
  const user = useUser();
  const [signingIn, setSigningIn] = useState(false);
  // Being signed out later must not close the form, which may hold unsaved work.
  const admitted = useRef(false);
  if (user) admitted.current = true;
  if (admitted.current) return <Editor />;
  return (
    <div className="empty">
      <title>{m.signIn.title}</title>
      <h1>{m.signIn.title}</h1>
      <p>{m.signIn.explanation}</p>
      <button type="button" className="button" onClick={() => setSigningIn(true)}>{m.signIn.submit}</button>
      {signingIn && <SignInDialog onClose={() => setSigningIn(false)} />}
    </div>
  );
}

/** Creates a recipe at /new, or edits the one named in the URL. */
function Editor() {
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
        onSave={(input, version) => (slug ? api.replaceRecipe(slug, input, version) : api.createRecipe(input))}
        onSaved={(saved) => navigate(`/recipes/${saved.slug}`, { replace: true })}
        onCancel={() => navigate(slug ? `/recipes/${slug}` : "/")}
      />
    </div>
  );
}
