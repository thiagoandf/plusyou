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
- **A new unit or ingredient weight:** add a row in `packages/core/src/units.ts` or `densities.ts`.
- **Name and colours:** `apps/web/src/config.ts` and the variables at the top of `apps/web/src/styles/base.css`.
- **A new recipe field:** `packages/core/src/recipe.ts`, a new file in `apps/api/migrations`, `apps/api/src/storage/d1.ts`, then the form and recipe page.

The API and website deploy as one Worker, so there is a single deploy and no CORS. They only meet over HTTP, so they can be split later.

## Run it locally

Needs Node 22.22 or newer.

```sh
npm install
cp apps/api/.dev.vars.example apps/api/.dev.vars
npm run dev
```

Open http://localhost:5173 and sign in with `dev-edit-token`. `npm test` and `npm run typecheck` check everything.

## Deploy to your subdomain

First time, from `apps/api`:

1. `npx wrangler login`
2. `npx wrangler d1 create plusyou-recipes`, then put the id it prints in `database_id` in `wrangler.jsonc`.
3. In `wrangler.jsonc`, uncomment `routes` and set your subdomain. The domain must be on the same Cloudflare account, and the subdomain must not already have a CNAME record.
4. From the repository root: `npm run deploy`
5. Back in `apps/api`, set the tokens. Generate each with `openssl rand -hex 32`:
   ```sh
   npx wrangler secret put EDIT_TOKEN    # you, on the website
   npx wrangler secret put AGENT_TOKEN   # your import agent
   ```

Until a token is set, nobody can write. After that, `npm run deploy` from the root is all you need; it also applies new database migrations.

Recipes are readable by anyone who has the address. To make the site private, put Cloudflare Access in front of the subdomain; an agent then needs an Access service token as well.

## Backup

```sh
curl https://recipes.example.com/api/export > recipes.json
```

Each entry in the file can be sent back with `PUT /api/recipes/<slug>`.
