import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import worker, { type Env } from "../src/index.ts";

const bindings = env as unknown as Env & { TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1] };

async function call(method: string, path: string, body?: unknown, token: string | null = "test-edit", headers = {}) {
  const request = new Request(`https://recipes.test/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }), ...headers },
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
    bindings.DB.prepare("DELETE FROM users"),
    bindings.DB.prepare("DELETE FROM events"),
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
    expect((await call("GET", "/session", undefined, "test-agent")).body.user).toMatchObject({ id: "agent", role: "editor" });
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

  it("refuses to overwrite a version the sender hasn't seen", async () => {
    const first = (await call("POST", "/recipes", { title: "Soup" })).body;
    const from = (updatedAt: string) => ({ "If-Match": `"${updatedAt}"` });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await call("PUT", "/recipes/soup", { title: "Ana's soup" }, "test-edit", from(first.updatedAt));
    expect(second.status).toBe(200);
    expect((await call("PUT", "/recipes/soup", { title: "Bia's soup" }, "test-edit", from(first.updatedAt))).status).toBe(412);
    expect((await call("GET", "/recipes/soup")).body.title).toBe("Ana's soup");
    await call("DELETE", "/recipes/soup");
    expect((await call("PUT", "/recipes/soup", { title: "Soup" }, "test-edit", from(second.body.updatedAt))).status).toBe(412);
    expect((await call("PUT", "/recipes/soup", { title: "Soup" })).status).toBe(201);
  });

  it("explains invalid input", async () => {
    const invalid = await call("POST", "/recipes", { title: "x", ingredients: [{ name: "egg", quantity: "lots" }] });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.issues).toEqual([{ path: "ingredients.0.quantity", message: 'Cannot read "lots" as an amount' }]);
    const several = await call("POST", "/recipes", { title: "", ingredients: [{ name: "", quantity: "lots" }] });
    expect(several.body.error.issues.map((issue: { path: string }) => issue.path).sort()).toEqual(["ingredients.0.name", "ingredients.0.quantity", "title"]);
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

const addUser = async (name: string, role: string): Promise<{ id: string; code: string }> => {
  const { body } = await call("POST", "/users", { name, role });
  return { id: body.user.id, code: body.code };
};
const log = async (query = "") => (await call("GET", `/events${query}`)).body.events;

describe("users", () => {
  it("lets only admins manage users and read the log", async () => {
    const editor = await addUser("Ana", "editor");
    for (const [method, path, body] of [
      ["GET", "/users"], ["POST", "/users", { name: "x", role: "admin" }], ["PATCH", `/users/${editor.id}`, { role: "admin" }],
      ["POST", `/users/${editor.id}/code`], ["DELETE", `/users/${editor.id}/code`], ["GET", "/events"],
    ] as const) {
      expect((await call(method, path, body, null)).status).toBe(401);
      expect((await call(method, path, body, editor.code)).status).toBe(403);
      expect((await call(method, path, body, "test-agent")).status).toBe(403);
    }
    const admin = await addUser("Bia", "admin");
    expect((await call("GET", "/users", undefined, admin.code)).body.users.map((u: { name: string }) => u.name)).toEqual(["Ana", "Bia"]);
  });

  it("signs in with a code however it is typed, until it is replaced or removed", async () => {
    const { id, code } = await addUser("Ana", "editor");
    expect(code).toMatch(/^([0-9a-z]{5}-){3}[0-9a-z]{5}$/);
    const typed = ` ${code.toUpperCase().replaceAll("-", " ").replaceAll("0", "O").replaceAll("1", "l")}`;
    expect((await call("GET", "/session", undefined, typed)).body.user).toEqual({ id, name: "Ana", role: "editor" });

    const next = (await call("POST", `/users/${id}/code`)).body.code;
    expect((await call("GET", "/session", undefined, code)).status).toBe(401);
    expect((await call("GET", "/session", undefined, next)).status).toBe(200);
    expect((await call("DELETE", `/users/${id}/code`)).status).toBe(204);
    expect((await call("GET", "/session", undefined, next)).status).toBe(401);
    expect((await call("GET", "/users")).body.users[0]).toMatchObject({ name: "Ana", hasAccess: false });
    // The code itself is stored nowhere.
    const { results } = await bindings.DB.prepare("SELECT * FROM users").all();
    expect(JSON.stringify([results, await log()])).not.toContain(next);
  });

  it("changes names and roles, but not an admin's own role or access", async () => {
    const admin = await addUser("Bia", "admin");
    const ana = await addUser("Ana", "contributor");
    expect((await call("PATCH", `/users/${ana.id}`, { name: "Ana Maria", role: "editor" }, admin.code)).status).toBe(200);
    expect((await call("GET", "/session", undefined, ana.code)).body.user).toMatchObject({ name: "Ana Maria", role: "editor" });
    expect((await log())[0]).toMatchObject({
      actor: { name: "Bia" }, action: "user.update", details: { role: "editor", previousRole: "contributor", previousName: "Ana" },
    });
    expect((await call("PATCH", `/users/${admin.id}`, { role: "editor" }, admin.code)).status).toBe(403);
    expect((await call("DELETE", `/users/${admin.id}/code`, undefined, admin.code)).status).toBe(403);
    expect((await call("POST", "/users", { name: "bia", role: "editor" })).status).toBe(409);
    expect((await call("PATCH", `/users/${ana.id}`, { name: "BIA" })).status).toBe(409);
    expect((await call("POST", "/users", { name: " ", role: "editor" })).status).toBe(400);
    expect((await call("POST", "/users", { name: "Eva", role: "king" })).status).toBe(400);
    expect((await call("PATCH", "/users/nobody", { name: "x" })).status).toBe(404);
  });
});

describe("contributors", () => {
  it("change only the recipes they added", async () => {
    const ana = await addUser("Ana", "contributor");
    await call("POST", "/recipes", { title: "Soup" });
    expect((await call("PUT", "/recipes/soup", { title: "Mine" }, ana.code)).status).toBe(403);
    expect((await call("DELETE", "/recipes/soup", undefined, ana.code)).status).toBe(403);
    expect((await call("GET", "/recipes/soup/history", undefined, ana.code)).body.canChange).toBe(false);

    expect((await call("POST", "/recipes", { title: "Cake" }, ana.code)).status).toBe(201);
    // An editor's change doesn't take the recipe away from her.
    expect((await call("PUT", "/recipes/cake", { title: "Big cake" })).status).toBe(200);
    expect((await call("GET", "/recipes/cake/history", undefined, ana.code)).body.canChange).toBe(true);
    expect((await call("PUT", "/recipes/cake", { title: "Cake" }, ana.code)).status).toBe(200);
    expect((await call("DELETE", "/recipes/cake", undefined, ana.code)).status).toBe(204);
    // She can bring back her own, but not over someone else's recipe.
    const afterDeleting = (await call("GET", "/recipes/cake/history", undefined, ana.code)).body;
    expect(afterDeleting.canChange).toBe(true);
    const deleted = afterDeleting.events[0];
    await call("PUT", "/recipes/cake", { title: "Another cake" });
    expect((await call("POST", "/recipes/cake/restore", { event: deleted.id }, ana.code)).status).toBe(403);
    await call("DELETE", "/recipes/cake");
    expect((await call("POST", "/recipes/cake/restore", { event: deleted.id }, ana.code)).status).toBe(200);
    expect((await call("GET", "/recipes/cake/history", undefined, ana.code)).body.canChange).toBe(true);
  });
});

describe("history", () => {
  it("records what changed and brings old versions back", async () => {
    const first = (await call("PUT", "/recipes/soup", {
      title: "Soup", tags: ["easy"], ingredients: [{ quantity: 1, unit: "cup", name: "water" }], steps: [{ text: "Boil" }],
    })).body;
    await call("PUT", "/recipes/soup", first); // nothing changed, so nothing is logged
    await call("PUT", "/recipes/soup", { ...first, ingredients: [{ quantity: 2, unit: "cup", name: "water" }] }, "test-agent");
    await call("DELETE", "/recipes/soup");

    const { events } = (await call("GET", "/recipes/soup/history")).body;
    expect(events.map((e: { action: string }) => e.action)).toEqual(["recipe.delete", "recipe.update", "recipe.create"]);
    expect(events[1]).toMatchObject({
      actor: { id: "agent" }, subject: { id: "soup", name: "Soup" }, restorable: true,
      details: { changes: [{ field: "ingredients", language: "en", removed: ["1 cup water"], added: ["2 cups water"] }] },
    });
    expect(events[2].restorable).toBe(false);

    const { updatedAt: _, ...original } = first;
    expect((await call("POST", "/recipes/soup/restore", { event: events[1].id })).status).toBe(200);
    expect((await call("GET", "/recipes/soup")).body).toMatchObject(original);
    expect((await call("GET", "/tags")).body.tags).toEqual([{ tag: "easy", count: 1 }]);
    expect((await call("GET", "/recipes?q=water")).body.recipes).toHaveLength(1);
    expect((await call("POST", "/recipes/soup/restore", { event: events[2].id })).status).toBe(404);
    await call("PUT", "/recipes/stew", { title: "Stew" });
    expect((await call("POST", "/recipes/stew/restore", { event: events[1].id })).status).toBe(404);
  });

  it("keeps names from the public", async () => {
    const ana = await addUser("Ana Secret", "editor");
    await call("POST", "/recipes", { title: "Soup" }, ana.code);
    expect((await call("GET", "/recipes/soup/history", undefined, null)).status).toBe(401);
    for (const path of ["/recipes", "/recipes/soup", "/export", "/tags"]) {
      const text = JSON.stringify((await call("GET", path, undefined, null)).body);
      expect(text).not.toContain("Ana Secret");
      expect(text).not.toContain(ana.id);
    }
  });

  it("pages and filters the central log", async () => {
    const ana = await addUser("Ana", "editor");
    await call("POST", "/session", undefined, ana.code);
    for (let n = 0; n < 51; n++) await call("PUT", `/recipes/r${n}`, { title: `R${n}` }, ana.code);
    const page = (await call("GET", `/events?actor=${ana.id}&kind=recipe`)).body;
    expect([page.events.length, page.more, page.events[0].subject.id]).toEqual([50, true, "r50"]);
    const rest = (await call("GET", `/events?actor=${ana.id}&kind=recipe&before=${page.events[49].id}`)).body;
    expect([rest.events.length, rest.more]).toEqual([1, false]);
    expect((await log("?kind=session")).map((e: { actor: { name: string } }) => e.actor.name)).toEqual(["Ana"]);
    expect((await log("?actor=owner")).map((e: { action: string }) => e.action)).toEqual(["user.create"]);
    expect((await call("GET", "/events?kind=x")).status).toBe(400);
  });
});
