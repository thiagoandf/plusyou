-- IF NOT EXISTS: these may already have been created by hand in the D1 console.
CREATE TABLE IF NOT EXISTS recipes (
  slug          TEXT PRIMARY KEY,
  title         TEXT NOT NULL,
  description   TEXT,
  image_url     TEXT,
  source        TEXT,
  servings      REAL,
  servings_unit TEXT,
  prep_minutes  INTEGER,
  cook_minutes  INTEGER,
  ingredients   TEXT NOT NULL, -- JSON array, see ingredientInput in packages/core
  steps         TEXT NOT NULL, -- JSON array, see stepInput in packages/core
  notes         TEXT,
  search_text   TEXT NOT NULL, -- lowercased, accent-free copy of the searchable fields
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recipe_tags (
  recipe_slug TEXT NOT NULL REFERENCES recipes (slug) ON DELETE CASCADE,
  tag         TEXT NOT NULL,
  PRIMARY KEY (recipe_slug, tag)
);

CREATE INDEX IF NOT EXISTS recipe_tags_by_tag ON recipe_tags (tag);
