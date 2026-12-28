import { createApp } from "./app.ts";
import { bearerTokens } from "./auth.ts";
import { D1RecipeStore } from "./storage/d1.ts";

export interface Env {
  DB: D1Database;
  /** For the person editing on the website. */
  EDIT_TOKEN?: string;
  /** Optional second token for an agent, so it can be revoked on its own. */
  AGENT_TOKEN?: string;
}

export default {
  fetch(request, env, ctx) {
    const app = createApp({
      store: new D1RecipeStore(env.DB),
      authorize: bearerTokens(env.EDIT_TOKEN, env.AGENT_TOKEN),
    });
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
