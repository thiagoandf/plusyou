import { AGENT_ID, OWNER_ID } from "@plusyou/core";
import { createApp } from "./app.ts";
import { bearerCodes } from "./auth.ts";
import { D1EventLog } from "./storage/d1-events.ts";
import { D1UserStore } from "./storage/d1-users.ts";
import { D1RecipeStore } from "./storage/d1.ts";

export interface Env {
  DB: D1Database;
  /** For the owner of the site: an admin who can't be removed. */
  EDIT_TOKEN?: string;
  /** Optional second token for an agent, so it can be revoked on its own. */
  AGENT_TOKEN?: string;
}

export default {
  fetch(request, env, ctx) {
    const users = new D1UserStore(env.DB);
    const app = createApp({
      recipes: new D1RecipeStore(env.DB),
      events: new D1EventLog(env.DB),
      users,
      authenticate: bearerCodes(
        [
          { token: env.EDIT_TOKEN, user: { id: OWNER_ID, name: "Owner", role: "admin" } },
          { token: env.AGENT_TOKEN, user: { id: AGENT_ID, name: "Agent", role: "editor" } },
        ],
        users,
      ),
    });
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
