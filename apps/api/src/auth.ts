import { type SessionUser, canManageUsers } from "@plusyou/core";
import type { MiddlewareHandler } from "hono";
import type { UserStore } from "./storage/types.ts";

/** Finds who is making a request. Swap this to use another login system. */
export type Authenticate = (request: Request) => Promise<SessionUser | null>;
export type SignedIn = { Variables: { user: SessionUser } };

const digest = (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));

// Without letters that look like digits, since people may type a code by hand.
const ALPHABET = "0123456789abcdefghjkmnpqrstvwxyz";

/** A sign-in code of 100 random bits, so it can't be guessed. */
export function newCode(): string {
  const random = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(random, (byte) => ALPHABET[byte % 32]).join("").replace(/.{5}(?=.)/g, "$&-");
}

/** Only the hash is stored. Spaces, dashes and look-alike letters don't matter when typing a code. */
export async function hashCode(code: string): Promise<string> {
  const plain = code.toLowerCase().replace(/[\s-]/g, "").replace(/o/g, "0").replace(/[il]/g, "1");
  return Array.from(new Uint8Array(await digest(plain)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Accepts the tokens set on the server, each for a fixed account, and the codes given to users. */
export function bearerCodes(builtIn: { token: string | undefined; user: SessionUser }[], users: UserStore): Authenticate {
  return async (request) => {
    const given = /^Bearer (.+)$/.exec(request.headers.get("Authorization") ?? "")?.[1];
    if (!given) return null;
    const givenHash = await digest(given);
    for (const { token, user } of builtIn) {
      // Equal-length hashes let the comparison take the same time for any guess.
      if (token && crypto.subtle.timingSafeEqual(givenHash, await digest(token))) return user;
    }
    return users.findByCode(await hashCode(given));
  };
}

export const requireUser = (authenticate: Authenticate): MiddlewareHandler<SignedIn> =>
  async (c, next) => {
    const user = await authenticate(c.req.raw);
    if (!user) {
      c.header("WWW-Authenticate", "Bearer");
      return c.json({ error: { message: "A valid token or code is required" } }, 401);
    }
    c.set("user", user);
    c.header("Cache-Control", "no-store");
    return next();
  };

/** For use after requireUser. */
export const requireAdmin: MiddlewareHandler<SignedIn> = async (c, next) =>
  canManageUsers(c.get("user")) ? next() : c.json({ error: { message: "Only admins can do this" } }, 403);
