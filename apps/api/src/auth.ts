import type { MiddlewareHandler } from "hono";

/** Decides whether a request may change recipes. Swap this to use another login system. */
export type Authorize = (request: Request) => Promise<boolean>;

const digest = (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));

/** Accepts any of the given bearer tokens. With none configured, nobody can write. */
export function bearerTokens(...configured: (string | undefined)[]): Authorize {
  const tokens = configured.filter((token): token is string => Boolean(token));
  return async (request) => {
    const given = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "")?.[1];
    if (!given) return false;
    const givenHash = await digest(given);
    let allowed = false;
    for (const token of tokens) {
      // Equal-length hashes let the comparison take the same time for any guess.
      if (crypto.subtle.timingSafeEqual(givenHash, await digest(token))) allowed = true;
    }
    return allowed;
  };
}

export const requireEditor = (authorize: Authorize): MiddlewareHandler =>
  async (c, next) => {
    if (await authorize(c.req.raw)) return next();
    c.header("WWW-Authenticate", "Bearer");
    return c.json({ error: { message: "A valid edit token is required" } }, 401);
  };
