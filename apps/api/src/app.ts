import {
  COUNT_UNITS,
  MAX_SLUG_LENGTH,
  normalizeTag,
  type RecipeData,
  recipeInput,
  recipeJsonSchema,
  SLUG_PATTERN,
  slugify,
  UNITS,
} from "@plusyou/core";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { type Authorize, requireEditor } from "./auth.ts";
import type { RecipeStore } from "./storage/types.ts";

export interface Services {
  store: RecipeStore;
  authorize: Authorize;
}

const notFound = (c: Context) => c.json({ error: { message: "Not found" } }, 404);

export function createApp({ store, authorize }: Services) {
  const app = new Hono().basePath("/api");
  const editor = requireEditor(authorize);
  const limit = bodyLimit({
    maxSize: 1024 * 1024,
    onError: (c) => c.json({ error: { message: "Recipe is larger than 1 MB" } }, 413),
  });

  app.notFound(notFound);
  app.onError((error, c) => {
    if (error instanceof HTTPException) {
      return c.json({ error: { message: error.message } }, error.status);
    }
    console.error(error);
    return c.json({ error: { message: "Something went wrong" } }, 500);
  });

  app.get("/", (c) =>
    c.json({
      name: "plusyou recipes API",
      auth: "Reading is public. Writing needs an 'Authorization: Bearer <token>' header.",
      endpoints: {
        "GET /api/schema": "JSON Schema of the recipe body used by POST and PUT",
        "GET /api/units": "The only units ingredients may use, with accepted aliases",
        "GET /api/tags": "Tags in use, with counts",
        "GET /api/recipes?q=&tag=&tag=": "Recipe summaries; words and tags must all match",
        "GET /api/recipes/:slug": "One full recipe",
        "POST /api/recipes": "Create a recipe; the slug is derived from the title",
        "PUT /api/recipes/:slug": "Create or fully replace the recipe at this slug; safe to retry",
        "DELETE /api/recipes/:slug": "Delete a recipe",
        "GET /api/export": "Every full recipe, for backups",
        "GET /api/session": "204 if the token may write, otherwise 401",
      },
    }),
  );
  app.get("/schema", (c) => c.json(recipeJsonSchema()));
  app.get("/units", (c) => c.json({ units: UNITS, countUnits: COUNT_UNITS }));
  app.get("/session", editor, (c) => c.body(null, 204));
  app.get("/tags", async (c) => c.json({ tags: await store.listTags() }));
  app.get("/export", async (c) => c.json({ recipes: await store.exportAll() }));

  app.get("/recipes", async (c) => {
    const tags = (c.req.queries("tag") ?? []).map(normalizeTag).filter(Boolean);
    return c.json({ recipes: await store.list({ query: c.req.query("q"), tags }) });
  });

  app.get("/recipes/:slug", async (c) => {
    const recipe = await store.get(c.req.param("slug"));
    return recipe ? c.json(recipe) : notFound(c);
  });

  app.post("/recipes", editor, limit, async (c) => {
    const body = await readRecipe(c);
    if (body instanceof Response) return body;
    const now = new Date().toISOString();
    const base = slugify(body.title);
    for (let n = 1; n <= 50; n++) {
      const suffix = n === 1 ? "" : `-${n}`;
      const slug = base.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-$/, "") + suffix;
      const recipe = { ...body, slug, createdAt: now, updatedAt: now };
      if (await store.insert(recipe)) {
        return c.json(recipe, 201, { Location: `/api/recipes/${slug}` });
      }
    }
    return c.json({ error: { message: "Too many recipes share this title" } }, 409);
  });

  app.put("/recipes/:slug", editor, limit, async (c) => {
    const slug = c.req.param("slug");
    if (slug.length > MAX_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) {
      return c.json(
        { error: { message: "Slugs use lowercase letters, digits and single hyphens, up to 80 characters" } },
        400,
      );
    }
    const body = await readRecipe(c);
    if (body instanceof Response) return body;
    const existing = await store.get(slug);
    const now = new Date().toISOString();
    const recipe = { ...body, slug, createdAt: existing?.createdAt ?? now, updatedAt: now };
    await store.save(recipe);
    return c.json(recipe, existing ? 200 : 201);
  });

  app.delete("/recipes/:slug", editor, async (c) =>
    (await store.delete(c.req.param("slug"))) ? c.body(null, 204) : notFound(c),
  );

  return app;
}

async function readRecipe(c: Context): Promise<RecipeData | Response> {
  let json: unknown;
  try {
    json = await c.req.json();
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    return c.json({ error: { message: "The body is not valid JSON" } }, 400);
  }
  if (json && typeof json === "object" && !Array.isArray(json)) {
    // Lets a client send back what it got from GET without stripping these first.
    const { slug: _slug, createdAt: _created, updatedAt: _updated, ...rest } = json as Record<string, unknown>;
    json = rest;
  }
  const result = recipeInput.safeParse(json);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path, message }) => ({ path: path.join("."), message }));
  return c.json({ error: { message: "The recipe is not valid", issues } }, 422);
}
