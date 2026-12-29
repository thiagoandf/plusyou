import {
  canChangeRecipe,
  COUNT_UNITS,
  type EventAction,
  MAX_SLUG_LENGTH,
  normalizeTag,
  type Recipe,
  recipeChanges,
  type RecipeData,
  recipeInput,
  recipeJsonSchema,
  type SessionUser,
  SLUG_PATTERN,
  slugify,
  UNITS,
} from "@plusyou/core";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { accountRoutes } from "./accounts.ts";
import { type Authenticate, requireUser, type SignedIn } from "./auth.ts";
import type { EventLog, NewEvent, RecipeStore, StoredRecipe, UserStore } from "./storage/types.ts";

export interface Services {
  recipes: RecipeStore;
  events: EventLog;
  users: UserStore;
  authenticate: Authenticate;
}

const notFound = (c: Context) => c.json({ error: { message: "Not found" } }, 404);

const forbidden = (c: Context) =>
  c.json({ error: { message: "You can only change recipes you added yourself" } }, 403);

/** Describes a change to a recipe for the log, or null when nothing changed. */
function recipeEvent(actor: SessionUser, action: EventAction, before: StoredRecipe | null, after: Recipe | null): NewEvent | null {
  const changes = recipeChanges(before?.recipe ?? null, after);
  if (before && after && changes.length === 0) return null;
  const { slug, title } = (after ?? before?.recipe)!;
  return {
    at: new Date().toISOString(),
    actor: { id: actor.id, name: actor.name },
    action,
    subject: { id: slug, name: title },
    // A whole new or deleted recipe isn't worth spelling out.
    details: before && after ? { changes } : {},
    before,
  };
}

export function createApp(services: Services) {
  const { recipes: store, events, authenticate } = services;
  const app = new Hono<SignedIn>().basePath("/api");
  const signedIn = requireUser(authenticate);
  const limit = bodyLimit({
    maxSize: 1024 * 1024,
    onError: (c) => c.json({ error: { message: "Recipe is larger than 1 MB" } }, 413),
  });

  app.use(async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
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
      auth: "Reading is public. Writing needs an 'Authorization: Bearer <token or code>' header.",
      endpoints: {
        "GET /api/schema": "JSON Schema of the recipe body used by POST and PUT",
        "GET /api/units": "The only units ingredients may use, with accepted aliases",
        "GET /api/tags": "Tags in use, with counts",
        "GET /api/recipes?q=&tag=&tag=": "Recipe summaries; words and tags must all match",
        "GET /api/recipes/:slug": "One full recipe",
        "POST /api/recipes": "Create a recipe; the slug is derived from the title",
        "PUT /api/recipes/:slug": "Create or fully replace the recipe at this slug; safe to retry. Send If-Match: \"<updatedAt>\" to refuse if it changed since",
        "DELETE /api/recipes/:slug": "Delete a recipe",
        "GET /api/export": "Every full recipe, for backups",
        "GET /api/recipes/:slug/history": "Who changed a recipe and how; needs a token",
        "POST /api/recipes/:slug/restore": "Bring back the version from before {event: id}",
        "GET /api/session": "Who the token belongs to, otherwise 401",
        "/api/users, /api/events": "Accounts and the log; for admins",
      },
    }),
  );
  app.get("/schema", (c) => c.json(recipeJsonSchema()));
  app.get("/units", (c) => c.json({ units: UNITS, countUnits: COUNT_UNITS }));
  app.route("/", accountRoutes(services));
  app.get("/tags", async (c) => c.json({ tags: await store.listTags() }));
  app.get("/export", async (c) => c.json({ recipes: await store.exportAll() }));

  app.get("/recipes", async (c) => {
    const tags = (c.req.queries("tag") ?? []).map(normalizeTag).filter(Boolean);
    return c.json({ recipes: await store.list({ query: c.req.query("q"), tags }) });
  });

  app.get("/recipes/:slug", async (c) => {
    const stored = await store.get(c.req.param("slug"));
    return stored ? c.json(stored.recipe) : notFound(c);
  });

  app.get("/recipes/:slug/history", signedIn, async (c) => {
    const slug = c.req.param("slug");
    const [stored, found] = await Promise.all([store.get(slug), events.forRecipe(slug)]);
    if (!stored && found.length === 0) return notFound(c);
    // A deleted recipe still belongs to whoever had added it.
    const deletion = !stored && found.find((event) => event.action === "recipe.delete");
    const last = stored || (deletion ? await events.versionBefore(deletion.id, slug) : null);
    return c.json({ canChange: canChangeRecipe(c.get("user"), last?.createdBy ?? null), events: found });
  });

  app.post("/recipes", signedIn, limit, async (c) => {
    const body = await readRecipe(c);
    if (body instanceof Response) return body;
    const user = c.get("user");
    const now = new Date().toISOString();
    const base = slugify(body.title);
    for (let n = 1; n <= 50; n++) {
      const suffix = n === 1 ? "" : `-${n}`;
      const slug = base.slice(0, MAX_SLUG_LENGTH - suffix.length).replace(/-$/, "") + suffix;
      const recipe = { ...body, slug, createdAt: now, updatedAt: now };
      if (await store.insert({ recipe, createdBy: user.id }, recipeEvent(user, "recipe.create", null, recipe)!)) {
        return c.json(recipe, 201, { Location: `/api/recipes/${slug}` });
      }
    }
    return c.json({ error: { message: "Too many recipes share this title" } }, 409);
  });

  app.put("/recipes/:slug", signedIn, limit, async (c) => {
    const slug = c.req.param("slug");
    if (slug.length > MAX_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) {
      return c.json(
        { error: { message: "Slugs use lowercase letters, digits and single hyphens, up to 80 characters" } },
        400,
      );
    }
    const body = await readRecipe(c);
    if (body instanceof Response) return body;
    const user = c.get("user");
    const existing = await store.get(slug);
    if (existing && !canChangeRecipe(user, existing.createdBy)) return forbidden(c);
    // An editor says which version it started from, so it can't undo a change it hasn't seen.
    const startedFrom = c.req.header("If-Match");
    if (startedFrom && startedFrom !== `"${existing?.recipe.updatedAt}"`) {
      return c.json({ error: { message: "The recipe has changed since this version was read" } }, 412);
    }
    const now = new Date().toISOString();
    const recipe = { ...body, slug, createdAt: existing?.recipe.createdAt ?? now, updatedAt: now };
    const event = recipeEvent(user, existing ? "recipe.update" : "recipe.create", existing, recipe);
    await store.save({ recipe, createdBy: existing ? existing.createdBy : user.id }, event);
    return c.json(recipe, existing ? 200 : 201);
  });

  app.delete("/recipes/:slug", signedIn, async (c) => {
    const user = c.get("user");
    const existing = await store.get(c.req.param("slug"));
    if (!existing) return notFound(c);
    if (!canChangeRecipe(user, existing.createdBy)) return forbidden(c);
    await store.delete(existing.recipe.slug, recipeEvent(user, "recipe.delete", existing, null)!);
    return c.body(null, 204);
  });

  /** Restoring is itself logged, so it can be undone too. */
  app.post("/recipes/:slug/restore", signedIn, async (c) => {
    const user = c.get("user");
    const slug = c.req.param("slug");
    const { event: eventId } = await c.req.json<{ event?: unknown }>().catch(() => ({ event: null }));
    const [existing, version] = await Promise.all([
      store.get(slug),
      Number.isInteger(eventId) ? events.versionBefore(eventId as number, slug) : null,
    ]);
    if (!version) return notFound(c);
    if (![version, existing].every((stored) => !stored || canChangeRecipe(user, stored.createdBy))) return forbidden(c);
    const recipe = { ...version.recipe, updatedAt: new Date().toISOString() };
    await store.save({ recipe, createdBy: version.createdBy }, recipeEvent(user, "recipe.restore", existing, recipe));
    return c.json(recipe);
  });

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
