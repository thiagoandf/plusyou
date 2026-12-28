import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import worker, { type Env } from "../src/index.ts";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1] };

async function call(method: string, path: string, body?: unknown, token: string | null = "test-edit") {
  const request = new Request(`https://recipes.test/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const response = await worker.fetch(request as never, bindings, {} as never);
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const titles = async (query: string) =>
  (await call("GET", `/recipes${query}`)).body.recipes.map((r: { title: string }) => r.title);

beforeEach(async () => {
  await applyD1Migrations(bindings.DB, bindings.TEST_MIGRATIONS);
  await bindings.DB.batch([
    bindings.DB.prepare("DELETE FROM recipe_tags"),
    bindings.DB.prepare("DELETE FROM recipes"),
  ]);
});

describe("access", () => {
  it("lets anyone read but only token holders write", async () => {
    expect((await call("GET", "/recipes", undefined, null)).status).toBe(200);
    for (const token of [null, "wrong"]) {
      expect((await call("POST", "/recipes", { title: "x" }, token)).status).toBe(401);
      expect((await call("PUT", "/recipes/x", { title: "x" }, token)).status).toBe(401);
      expect((await call("DELETE", "/recipes/x", undefined, token)).status).toBe(401);
      expect((await call("GET", "/session", undefined, token)).status).toBe(401);
    }
    expect((await call("GET", "/session", undefined, "test-agent")).status).toBe(204);
  });

  it("refuses writes when no token is configured", async () => {
    const request = new Request("https://recipes.test/api/session", {
      headers: { Authorization: "Bearer undefined" },
    });
    const response = await worker.fetch(request as never, { DB: bindings.DB }, {} as never);
    expect(response.status).toBe(401);
  });
});

describe("recipes", () => {
  it("creates, reads, replaces and deletes", async () => {
    const created = await call("POST", "/recipes", {
      title: "Crème Brûlée",
      tags: ["Course: Dessert"],
      ingredients: [{ quantity: "1 1/2", unit: "cups", name: "cream" }],
      steps: [{ text: "Bake at 150°C" }],
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ slug: "creme-brulee", tags: ["course:dessert"] });
    expect((await call("GET", "/recipes/creme-brulee")).body).toEqual(created.body);

    // A fetched recipe can be edited and sent straight back.
    const updated = await call("PUT", "/recipes/creme-brulee", { ...created.body, title: "Custard", tags: ["easy"] });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ slug: "creme-brulee", title: "Custard", createdAt: created.body.createdAt });
    expect((await call("GET", "/tags")).body.tags).toEqual([{ tag: "easy", count: 1 }]);

    expect((await call("DELETE", "/recipes/creme-brulee")).status).toBe(204);
    expect((await call("DELETE", "/recipes/creme-brulee")).status).toBe(404);
    expect((await call("GET", "/recipes/creme-brulee")).status).toBe(404);
    expect((await call("GET", "/tags")).body.tags).toEqual([]);
  });

  it("gives repeated titles their own slug, while PUT stays idempotent", async () => {
    await call("POST", "/recipes", { title: "Soup" });
    expect((await call("POST", "/recipes", { title: "Soup" })).body.slug).toBe("soup-2");
    expect((await call("PUT", "/recipes/stew", { title: "Stew" })).status).toBe(201);
    expect((await call("PUT", "/recipes/stew", { title: "Stew" })).status).toBe(200);
    expect((await call("GET", "/export")).body.recipes).toHaveLength(3);
  });

  it("explains invalid input", async () => {
    const invalid = await call("POST", "/recipes", { title: "x", ingredients: [{ name: "egg", quantity: "lots" }] });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.issues[0].path).toBe("ingredients.0.quantity");
    expect((await call("POST", "/recipes", "{nope")).status).toBe(400);
    expect((await call("PUT", "/recipes/Bad_Slug", { title: "x" })).status).toBe(400);
    expect((await call("POST", "/recipes", { title: "x", notes: "y".repeat(1_100_000) })).status).toBe(413);
    expect((await call("GET", "/nope")).status).toBe(404);
  });

  it("filters by words and tags", async () => {
    await call("POST", "/recipes", {
      title: "Pão de Queijo", tags: ["cuisine:brazilian", "snack"], ingredients: [{ name: "tapioca flour" }],
    });
    await call("POST", "/recipes", { title: "Feijoada", tags: ["cuisine:brazilian", "meal:dinner"] });
    expect(await titles("")).toEqual(["Feijoada", "Pão de Queijo"]);
    expect(await titles("?q=pao")).toEqual(["Pão de Queijo"]);
    expect(await titles("?q=tapioca+queijo")).toEqual(["Pão de Queijo"]);
    expect(await titles("?q=%25")).toEqual([]);
    expect(await titles("?tag=cuisine:brazilian")).toHaveLength(2);
    expect(await titles("?tag=cuisine:brazilian&tag=snack")).toEqual(["Pão de Queijo"]);
    expect(await titles("?tag=cuisine:brazilian&tag=nope")).toEqual([]);
    expect(await titles(`?q=${"long".repeat(40)}`)).toEqual([]);
  });

  it("stores translations, and finds and lists recipes by them", async () => {
    const created = await call("POST", "/recipes", {
      language: "pt-BR", title: "Bolo de cenoura", ingredients: [{ quantity: 3, name: "cenouras" }],
      translations: { en: { title: "Carrot cake", ingredients: [{ name: "carrots" }] } },
    });
    expect(created.status).toBe(201);
    expect((await call("GET", "/recipes/bolo-de-cenoura")).body).toEqual(created.body);
    expect((await call("PUT", "/recipes/bolo-de-cenoura", created.body)).status).toBe(200);
    for (const word of ["carrots", "cenouras", "cake", "bolo"]) expect(await titles(`?q=${word}`)).toEqual(["Bolo de cenoura"]);
    expect((await call("GET", "/recipes")).body.recipes[0]).toMatchObject({
      language: "pt-BR", translations: { en: { title: "Carrot cake", description: null, servingsUnit: null } },
    });
  });

  it("serves the schema", async () => {
    expect((await call("GET", "/schema")).body.properties.ingredients.type).toBe("array");
    expect((await call("GET", "")).status).toBe(200);
  });
});
