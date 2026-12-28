ALTER TABLE recipes ADD COLUMN language TEXT NOT NULL DEFAULT 'en';
ALTER TABLE recipes ADD COLUMN translations TEXT NOT NULL DEFAULT '{}'; -- JSON by language, see translationInput in packages/core
