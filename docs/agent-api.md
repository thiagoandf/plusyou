# Importing recipes with an agent

Give an agent this file, the site address and the `AGENT_TOKEN`.

Base URL: `https://<your-subdomain>/api`. Reading needs no token. Writing needs `Authorization: Bearer <token>`.

| Request | Purpose |
| --- | --- |
| `GET /schema` | JSON Schema of the recipe body. Read this first. |
| `GET /tags` | Tags in use. Reuse these before inventing new ones. |
| `GET /units` | Convertible units and accepted aliases |
| `GET /recipes?q=words&tag=a&tag=b` | Summaries; every word and tag must match |
| `GET /recipes/:slug` | One full recipe |
| `PUT /recipes/:slug` | Create or fully replace. **Use this for imports.** |
| `POST /recipes` | Create with a slug made from the title. Repeating it creates a duplicate. |
| `DELETE /recipes/:slug` | Delete |

## Example

```sh
curl -X PUT "$BASE/recipes/grandmas-carrot-cake" \
  -H "Authorization: Bearer $AGENT_TOKEN" -H "Content-Type: application/json" \
  -d '{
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
    "notes": "Better the next day."
  }'
```

## Rules for a good import

1. **Choose the slug yourself and use `PUT`**, so a retry replaces the recipe instead of duplicating it. Slugs are lowercase letters, digits and hyphens. Check `GET /recipes/:slug` first: if a different recipe has that slug, pick another.
2. **Transcribe, don't improve.** Keep the original amounts and units; the site converts them. Leave out what the page doesn't say, such as servings or times.
3. **Mark doubt.** If something is hard to read, give your best reading, say what was unclear in `notes`, and add the tag `needs-review`. Filter by that tag on the site to check them.
4. **Keep `name` to the ingredient.** Preparation goes in `note`. "1 cup butter, softened" is name `butter`, note `softened`. Volume-to-weight conversion depends on the name ending in the ingredient ("unsalted butter").
5. **One action per step.** Write temperatures as `180°C` or `350°F` so they can be converted.
6. **Group tags with a prefix** where it helps: `cuisine:italian`, `meal:dinner`.
7. **Sections** ("For the sauce"): repeat the same `section` on each item that belongs to it.

`PUT` replaces the whole recipe. To change one field, `GET` it, edit the result and send all of it back.

## Errors

Errors look like `{ "error": { "message": "...", "issues": [{ "path": "ingredients.0.quantity", "message": "..." }] } }`.

- `401`: missing or wrong token
- `422`: a field is invalid; `issues` says which. Unknown fields are rejected, so typos don't lose data.
- `400`: malformed JSON or slug
