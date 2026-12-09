ALTER TABLE "SicorArena" ALTER COLUMN "match" DROP NOT NULL;

-- Retire the old default only when no play was recorded, or when its result
-- already exists in the archive. Keep every recorded score and result.
UPDATE "SicorArena" AS arena
SET "match" = NULL
WHERE arena."match" @> '{
  "title": "Tapak Suci Championship",
  "arena": "Arena 1",
  "number": "01",
  "category": "Tanding Dewasa Putra",
  "yellow": {"name": "Faisal Akbar", "team": "Kontingen Kuning"},
  "blue": {"name": "Teuku Rafi", "team": "Kontingen Biru"},
  "mode": "consensus",
  "judges": 4,
  "rounds": 2,
  "window": 3,
  "duration": 120
}'::jsonb
AND (
  (
    arena."match"->>'phase' = 'ready'
    AND NOT EXISTS (
      SELECT 1 FROM "SicorScoreEvent" AS score WHERE score."matchId"::text = arena."match"->>'id'
    )
  )
  OR (
    arena."match"->>'phase' = 'final'
    AND EXISTS (
      SELECT 1 FROM "SicorResult" AS archive WHERE archive."id"::text = arena."match"->>'id'
    )
  )
);

-- Retain the recorded demo results for audit while excluding the seeded
-- matchup from the operating arena's history and exports.
UPDATE "SicorResult"
SET "match" = jsonb_set("match", '{legacySample}', 'true'::jsonb)
WHERE "match" @> '{
  "title": "Tapak Suci Championship",
  "arena": "Arena 1",
  "number": "01",
  "category": "Tanding Dewasa Putra",
  "yellow": {"name": "Faisal Akbar", "team": "Kontingen Kuning"},
  "blue": {"name": "Teuku Rafi", "team": "Kontingen Biru"},
  "mode": "consensus",
  "judges": 4,
  "rounds": 2,
  "window": 3,
  "duration": 120
}'::jsonb;
