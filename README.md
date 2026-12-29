# plusyou

A home for cooking recipes: browse, search, filter by tag, scale servings, convert measurements while you cook, and add or edit recipes. People can be given accounts, and every change is logged and can be undone. Runs on Cloudflare Workers with a D1 (SQLite) database.

## Layout

| Path | What it does | Knows about |
| --- | --- | --- |
| `packages/core` | Recipe format, unit conversion, text parsing. No I/O. | nothing else |
| `apps/api` | JSON API and storage | `core` |
| `apps/web` | React website | `core`, and the API over HTTP |
| `docs/agent-api.md` | Guide for an agent importing recipes | |

Where to make common changes:

- **Another database:** implement the interfaces in `apps/api/src/storage/types.ts` and swap them in `apps/api/src/index.ts`.
- **Another login method:** replace the `Authenticate` function in `apps/api/src/auth.ts`.
- **What each role may do:** `packages/core/src/users.ts`.
- **Another frontend:** anything that speaks HTTP can use the API. The current site's calls are all in `apps/web/src/api/client.ts`.
- **A new unit or ingredient weight:** add a row in `packages/core/src/units.ts` or `densities.ts`. Recipes can only use units listed in `units.ts`; their Portuguese names are in `unit-names.ts`.
- **A new recipe language:** add it in `packages/core/src/language.ts`, then its unit names in `unit-names.ts` and the website's texts in `apps/web/src/i18n`.
- **Wording on the website:** `apps/web/src/i18n/en.ts` and `pt-BR.ts`. The type checker reports a text missing from either.
- **The name of a tag in Portuguese:** `tagNames` in `apps/web/src/i18n/pt-BR.ts`. Tags are stored in English.
- **Security headers:** `apps/web/public/_headers`. A script or service from another address has to be allowed there.
- **Icon:** `apps/web/public/favicon.svg`, and the PNG versions of it in `apps/web/public/icons`.
- **Name and colours:** `apps/web/src/config.ts` and the variables at the top of `apps/web/src/styles/base.css`, once for dark and once for light. The background is repeated in `src/lib/theme.ts` and `public/theme.js`.
- **A new recipe field:** `packages/core/src/recipe.ts`, a new file in `apps/api/migrations`, `apps/api/src/storage/d1.ts`, then the form and recipe page.

The API and website deploy as one Worker, so there is a single deploy and no CORS. They only meet over HTTP, so they can be split later.

## People, roles and history

Reading is public. To add or change recipes, someone signs in with a personal code. Admins create those at `/admin`; each is shown once, because only its hash is stored.

| Role | May |
| --- | --- |
| Admin | Manage people, see the activity log, change any recipe |
| Editor | Add, change and delete any recipe |
| Contributor | Add recipes; change and delete only their own |

Two accounts come from the server's secrets instead: `EDIT_TOKEN` is the site owner, an admin who can't be removed, and `AGENT_TOKEN` is an editor for an import agent.

Every change to a recipe or an account is logged in the `events` table, with the previous version of the recipe. People who are signed in see a recipe's history on its page and can restore earlier versions; admins see everything at `/admin`. A deleted recipe can be brought back from its old address. Visitors never see names.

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

Open http://localhost:5173 and sign in with `dev-edit-token`. `npm run check` runs the type checker and every test.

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

4. In the Worker's settings, add two secrets, each generated with `openssl rand -hex 32`: `EDIT_TOKEN` for you, the site owner, and `AGENT_TOKEN` for an import agent.

The subdomain is set under `routes` in `wrangler.jsonc`. It must not already have a CNAME record.

The build runs `npm run check` first, so a push that breaks a test is not deployed.

Cloudflare's default build token cannot change databases, so a push does not apply new migrations. Run those in the D1 console before pushing the code that needs them.

To deploy from a computer instead, run `npx wrangler login` in `apps/api`, then `npm run deploy` from the root. That applies migrations too.

Until `EDIT_TOKEN` is set, nobody can sign in.

Recipes are readable by anyone who has the address. To make the site private, put Cloudflare Access in front of the subdomain; an agent then needs an Access service token as well.

## Backup

```sh
curl https://recipes.thiago.page/api/export > recipes.json
```

This holds the recipes only, not the accounts or the log. Each entry in the file can be sent back with `PUT /api/recipes/<slug>`.
