# plusyou

A home for cooking recipes: browse, search, filter by tag, scale servings, convert measurements while you cook, and add or edit recipes. Runs on Cloudflare Workers with a D1 (SQLite) database.

## Layout

| Path | What it does | Knows about |
| --- | --- | --- |
| `packages/core` | Recipe format, unit conversion, text parsing. No I/O. | nothing else |
| `apps/api` | JSON API and storage | `core` |
| `apps/web` | React website | `core`, and the API over HTTP |
| `docs/agent-api.md` | Guide for an agent importing recipes | |

Where to make common changes:

- **Another database:** implement `RecipeStore` (`apps/api/src/storage/types.ts`) and swap it in `apps/api/src/index.ts`.
- **Another login method:** replace the `Authorize` function in `apps/api/src/auth.ts`.
- **Another frontend:** anything that speaks HTTP can use the API. The current site's calls are all in `apps/web/src/api/client.ts`.
- **A new unit or ingredient weight:** add a row in `packages/core/src/units.ts` or `densities.ts`. Recipes can only use units listed in `units.ts`; their Portuguese names are in `unit-names.ts`.
- **A new recipe language:** add it in `packages/core/src/language.ts`, then its unit names in `unit-names.ts` and the website's texts in `apps/web/src/i18n`.
- **Wording on the website:** `apps/web/src/i18n/en.ts` and `pt-BR.ts`. The type checker reports a text missing from either.
- **The name of a tag in Portuguese:** `tagNames` in `apps/web/src/i18n/pt-BR.ts`. Tags are stored in English.
- **Icon:** `apps/web/public/favicon.svg`, and the PNG versions of it in `apps/web/public/icons`.
- **Name and colours:** `apps/web/src/config.ts` and the variables at the top of `apps/web/src/styles/base.css`.
- **A new recipe field:** `packages/core/src/recipe.ts`, a new file in `apps/api/migrations`, `apps/api/src/storage/d1.ts`, then the form and recipe page.

The API and website deploy as one Worker, so there is a single deploy and no CORS. They only meet over HTTP, so they can be split later.

## Installing and offline use

The site can be installed from the browser's menu ("Add to Home Screen"). A service worker, generated during the build from `apps/web/vite.config.ts`, keeps the site itself on the device. `apps/web/src/api/saved-copy.ts` keeps a copy of every recipe, used when the server can't be reached within five seconds. Adding and editing need a connection.

After a deploy, a device downloads the new version in the background and switches to it on the next page change. The service worker only runs in a production build, not with `npm run dev`.

## Run it locally

Needs Node 22.22 or newer.

```sh
npm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
npm run dev
```

Open http://localhost:5173 and sign in with `dev-edit-token`. `npm test` and `npm run typecheck` check everything.

## Deploy to your subdomain

The site runs at https://recipes.thiago.page. The database and both secrets already exist there, so to have Cloudflare deploy every push to `main` (Workers Builds), only step 3 is left. The full setup, in the Cloudflare dashboard, is:

1. Create a D1 database named `plusyou-recipes`. Put its id in `database_id` in `apps/api/wrangler.jsonc` and push.
2. In the database's console, run the SQL in `apps/api/migrations`, one statement at a time.
3. Under Workers & Pages, create an application from this repository:

   | Setting | Value |
   | --- | --- |
   | Name | `plusyou` (must match `name` in `wrangler.jsonc`) |
   | Root directory | `/apps/api` |
   | Build command | `cd ../.. && npm ci && npm run build` |
   | Deploy command | `npx wrangler deploy` |

4. In the Worker's settings, add two secrets, each generated with `openssl rand -hex 32`: `EDIT_TOKEN` for you, on the website, and `AGENT_TOKEN` for an import agent.

The subdomain is set under `routes` in `wrangler.jsonc`. It must not already have a CNAME record.

Cloudflare's default build token cannot change databases, so a push does not apply new migrations. Run those in the D1 console before pushing the code that needs them.

To deploy from a computer instead, run `npx wrangler login` in `apps/api`, then `npm run deploy` from the root. That applies migrations too.

Until a token is set, nobody can write.

Recipes are readable by anyone who has the address. To make the site private, put Cloudflare Access in front of the subdomain; an agent then needs an Access service token as well.

## Backup

```sh
curl https://recipes.thiago.page/api/export > recipes.json
```

Each entry in the file can be sent back with `PUT /api/recipes/<slug>`.
