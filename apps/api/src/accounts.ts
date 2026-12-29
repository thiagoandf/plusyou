import { EVENT_KINDS, type EventAction, type LogEvent, ROLES, type SessionUser } from "@plusyou/core";
import { type Context, Hono } from "hono";
import { z } from "zod";
import { hashCode, newCode, requireAdmin, requireUser, type SignedIn } from "./auth.ts";
import type { Services } from "./app.ts";
import type { NewEvent } from "./storage/types.ts";

const name = z.string().trim().min(1).max(60);
const role = z.enum(ROLES);
const newUser = z.strictObject({ name, role });
const userChanges = z.strictObject({ name: name.optional(), role: role.optional() });
const eventQuery = z.object({
  actor: z.string().max(100).optional(),
  kind: z.enum(EVENT_KINDS).optional(),
  before: z.coerce.number().int().positive().optional(),
});
const PAGE = 50;

const about = (
  actor: SessionUser, action: EventAction, subject: SessionUser | null, details: LogEvent["details"] = {},
): NewEvent => ({
  at: new Date().toISOString(),
  actor: { id: actor.id, name: actor.name },
  action,
  subject: subject && { id: subject.id, name: subject.name },
  details,
});

/** Signing in, managing users, and the central log. */
export function accountRoutes({ users, events, authenticate }: Services) {
  const app = new Hono<SignedIn>();
  const signedIn = requireUser(authenticate);
  const fail = (c: Context, status: 400 | 403 | 404 | 409, message: string) => c.json({ error: { message } }, status);
  const nameTaken = (c: Context) => fail(c, 409, "Someone already has this name");
  const readBody = async <T>(c: Context, schema: z.ZodType<T>) => schema.safeParse(await c.req.json().catch(() => null)).data;

  app.get("/session", signedIn, (c) => c.json({ user: c.get("user") }));
  /** The same, for someone who has just typed their code. */
  app.post("/session", signedIn, async (c) => {
    await events.add(about(c.get("user"), "session.start", null));
    return c.json({ user: c.get("user") });
  });

  app.use("/users/*", signedIn, requireAdmin);
  app.use("/events", signedIn, requireAdmin);

  app.get("/users", async (c) => c.json({ users: await users.list() }));

  app.post("/users", async (c) => {
    const input = await readBody(c, newUser);
    if (!input) return fail(c, 400, "A user needs a name of up to 60 characters and a role");
    const user = { id: crypto.randomUUID(), ...input };
    const code = newCode();
    const event = about(c.get("user"), "user.create", user, { role: user.role });
    const added = await users.insert({ ...user, codeHash: await hashCode(code), createdAt: event.at }, event);
    return added ? c.json({ user, code }, 201) : nameTaken(c);
  });

  app.patch("/users/:id", async (c) => {
    const user = await users.get(c.req.param("id"));
    if (!user) return fail(c, 404, "Not found");
    const input = await readBody(c, userChanges);
    if (!input) return fail(c, 400, "Only a name of up to 60 characters and a role can be changed");
    const next = { ...user, ...input };
    if (next.role !== user.role && user.id === c.get("user").id) return fail(c, 403, "You can't change your own role");
    if (next.role === user.role && next.name === user.name) return c.json({ user });
    const event = about(c.get("user"), "user.update", next, {
      ...(next.role !== user.role && { role: next.role, previousRole: user.role }),
      ...(next.name !== user.name && { previousName: user.name }),
    });
    return (await users.update(user.id, next, event)) ? c.json({ user: next }) : nameTaken(c);
  });

  /** Replaces the code, which also gives access back to someone who had lost it. */
  app.post("/users/:id/code", async (c) => {
    const user = await users.get(c.req.param("id"));
    if (!user) return fail(c, 404, "Not found");
    const code = newCode();
    await users.setCode(user.id, await hashCode(code), about(c.get("user"), "user.code", user));
    return c.json({ user, code });
  });

  app.delete("/users/:id/code", async (c) => {
    const user = await users.get(c.req.param("id"));
    if (!user) return fail(c, 404, "Not found");
    if (user.id === c.get("user").id) return fail(c, 403, "You can't remove your own access");
    await users.setCode(user.id, null, about(c.get("user"), "user.revoke", user));
    return c.body(null, 204);
  });

  app.get("/events", async (c) => {
    const query = eventQuery.safeParse(c.req.query()).data;
    if (!query) return fail(c, 400, "Unknown filter");
    const found = await events.list({ actorId: query.actor, kind: query.kind, before: query.before, limit: PAGE + 1 });
    return c.json({ events: found.slice(0, PAGE), more: found.length > PAGE });
  });

  return app;
}
