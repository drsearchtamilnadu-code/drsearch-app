-- Review writing rules brought over from review.beingbrief.in: a language per business, and no near-identical drafts.
ALTER TABLE review_pages ADD COLUMN IF NOT EXISTS default_language text NOT NULL DEFAULT 'en' CHECK (default_language IN ('en','ta','tanglish','hi'));

-- Keyed hashes of a draft's words and letter groups, enough to tell two drafts are alike. The text itself is never stored.
CREATE TABLE IF NOT EXISTS review_draft_prints (
  id bigserial PRIMARY KEY,
  page_id uuid NOT NULL REFERENCES review_pages(id) ON DELETE CASCADE,
  words integer[] NOT NULL,
  grams integer[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS review_draft_prints_idx ON review_draft_prints(page_id, id DESC);
