-- When the server last started a review check for a location (services/reviews.ts, syncDueReviews).
ALTER TABLE business_locations ADD COLUMN IF NOT EXISTS reviews_checked_at timestamptz;
