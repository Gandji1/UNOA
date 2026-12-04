-- Assessments, third part (lot 033): the written comment was the only way to
-- give a correction back. A teacher may now publish a model answer — written,
-- illustrated, as a document, in video or in audio — and attach a spoken or
-- annotated return to a single copy. The usual academic exercises (travaux
-- dirigés, travaux pratiques, étude de cas, problème) take their own name.

-- The kinds of exercise are a closed list in the base; it gains the usual
-- university ones. The original constraint is unnamed, so it is found by text.
DO $$
DECLARE
    name text;
BEGIN
    SELECT conname INTO STRICT name FROM pg_constraint
    WHERE conrelid = 'unoa.assessment'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%''quiz''%';
    EXECUTE format('ALTER TABLE unoa.assessment DROP CONSTRAINT %I', name);
END;
$$;
ALTER TABLE unoa.assessment ADD CONSTRAINT assessment_kinds
    CHECK (kind IN ('quiz', 'assignment', 'exam', 'tutorial', 'practical', 'case_study', 'problem'));

-- Model answer of an assessment, published once the condition is met.
CREATE TABLE unoa.assessment_solution (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id uuid NOT NULL REFERENCES unoa.assessment(id),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
    body text CHECK (body IS NULL OR length(body) BETWEEN 1 AND 60000),
    asset_id uuid REFERENCES unoa.lesson_asset(id),
    visibility text NOT NULL DEFAULT 'after_grading' CHECK (visibility IN ('after_close', 'after_grading', 'immediate')),
    author_id uuid NOT NULL REFERENCES unoa.account(id),
    published_by uuid REFERENCES unoa.account(id),
    published_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (body IS NOT NULL OR asset_id IS NOT NULL),
    CHECK ((published_by IS NULL) = (published_at IS NULL))
);
CREATE INDEX assessment_solution_of ON unoa.assessment_solution(assessment_id);

-- A spoken, filmed or annotated return attached to one marked copy.
ALTER TABLE unoa.grading ADD COLUMN feedback_asset_id uuid REFERENCES unoa.lesson_asset(id);

INSERT INTO unoa.notification_event(code, module, variables, sensitive) VALUES
    ('ass.solution', 'ASS', '{title}', false)
ON CONFLICT (code) DO NOTHING;
