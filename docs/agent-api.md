# Importing recipes with an agent

Give an agent this file, the site address and the `AGENT_TOKEN`.

Base URL: `https://<your-subdomain>/api`. Reading needs no token. Writing needs `Authorization: Bearer <token>`.

| Request | Purpose |
| --- | --- |
| `GET /schema` | JSON Schema of the recipe body. Read this first. |
| `GET /tags` | Tags in use. Reuse these before inventing new ones. |
| `GET /units` | The only units an ingredient may use: `units` convert (with accepted aliases), `countUnits` don't |
| `GET /recipes?q=words&tag=a&tag=b` | Summaries; every word and tag must match |
| `GET /recipes/:slug` | One full recipe |
| `PUT /recipes/:slug` | Create or fully replace. **Use this for imports.** |
| `POST /recipes` | Create with a slug made from the title. Repeating it creates a duplicate. |
| `DELETE /recipes/:slug` | Delete |
| `GET /recipes/:slug/history` | Who changed it and how; needs the token |
| `POST /recipes/:slug/restore` | Bring back the version from before `{"event": <id>}` in the history |

## Example

```sh
curl -X PUT "$BASE/recipes/grandmas-carrot-cake" \
  -H "Authorization: Bearer $AGENT_TOKEN" -H "Content-Type: application/json" \
  -d '{
    "language": "en",
    "title": "Grandma'\''s carrot cake",
    "description": "Moist cake with a cream cheese frosting.",
    "source": "Handwritten notebook, page 12",
    "servings": 12,
    "servingsUnit": "slices",
    "prepMinutes": 25,
    "cookMinutes": 45,
    "tags": ["meal:dessert", "vegetarian"],
    "ingredients": [
      { "quantity": "2 1/2", "unit": "cups", "name": "flour", "note": "sifted" },
      { "quantity": "3-4", "name": "carrots", "note": "grated" },
      { "name": "salt", "note": "to taste" },
      { "quantity": 200, "unit": "g", "name": "cream cheese", "section": "Frosting" }
    ],
    "steps": [
      { "text": "Heat the oven to 180°C." },
      { "text": "Beat until smooth.", "section": "Frosting" }
    ],
    "notes": "Better the next day.",
    "translations": {
      "pt-BR": {
        "title": "Bolo de cenoura da vovó",
        "description": "Bolo fofinho com cobertura de cream cheese.",
        "servingsUnit": "fatias",
        "ingredients": [
          { "name": "farinha de trigo", "note": "peneirada" },
          { "name": "cenouras", "note": "raladas" },
          { "name": "sal", "note": "a gosto" },
          { "name": "cream cheese", "section": "Cobertura" }
        ],
        "steps": [
          { "text": "Aqueça o forno a 180°C." },
          { "text": "Bata até ficar homogêneo.", "section": "Cobertura" }
        ],
        "notes": "Melhor no dia seguinte."
      }
    }
  }'
```

## Rules for a good import

1. **Choose the slug yourself and use `PUT`**, so a retry replaces the recipe instead of duplicating it. Slugs are lowercase letters, digits and hyphens. Check `GET /recipes/:slug` first: if a different recipe has that slug, pick another.
2. **Transcribe, don't improve.** Keep the original amounts and units; the site converts them. Don't convert them yourself. Leave out what the page doesn't say, such as servings or times.
3. **Mark doubt.** If something is hard to read, give your best reading, say what was unclear in `notes`, and add the tag `needs-review`. Filter by that tag on the site to check them.
4. **Use only the units from `GET /units`.** Spellings like "Tablespoons", "T", "xícaras" and "colheres de sopa" are accepted. For a word that isn't listed, such as "a glug", omit `unit` and put the original wording in `note`; don't swap in a different unit.
5. **Keep `name` to the ingredient.** Preparation goes in `note`. "1 cup butter, softened" is name `butter`, note `softened`. Volume-to-weight conversion depends on the name ending in the ingredient ("unsalted butter").
6. **One action per step.** Write temperatures as `180°C` or `350°F` so they can be converted.
7. **Group tags with a prefix** where it helps: `cuisine:italian`, `meal:dinner`.
8. **Sections** ("For the sauce"): repeat the same `section` on each item that belongs to it.
9. **Provide every recipe in both `en` and `pt-BR`.** Set `language` to the language of the page and transcribe it there; it defaults to `en`, so always send it for Portuguese recipes. Put your translation under `translations`.
   - `ingredients` and `steps` need one entry per original entry, in the same order. Amounts and units aren't repeated; the site translates units itself.
   - Text left out of a translation shows in the original language, so translate every note and section too.
   - Leave `source` and `tags` as they are. They are shared, so use English tags for all recipes.
   - Keep names of dishes that aren't normally translated, such as "Brigadeiro".

`PUT` replaces the whole recipe, translations included. To change one field, `GET` it, edit the result and send all of it back. Add the header `If-Match: "<updatedAt>"` with the `updatedAt` you got, so you don't undo a change made in between.

## Errors

Errors look like `{ "error": { "message": "...", "issues": [{ "path": "ingredients.0.quantity", "message": "..." }] } }`.

- `401`: missing or wrong token
- `412`: the recipe changed after the version named in `If-Match`
- `403`: the account may not change this recipe
- `422`: a field is invalid; `issues` says which. Unknown fields are rejected, so typos don't lose data.
- `400`: malformed JSON or slug
