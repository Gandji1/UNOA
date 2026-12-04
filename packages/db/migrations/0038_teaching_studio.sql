-- Teaching studio, second part (lot 031): a teacher proposes a course to the
-- head of their department, who decides. The administrative cascade is kept
-- (ADR-0016: the head creates the courses of the department), but the teacher
-- is no longer left waiting: the proposal carries the syllabus, and an accepted
-- proposal creates the catalogue course and hands its first draft to its author.

INSERT INTO unoa.permission(code, module, label, sensitive) VALUES
    ('lms.propose', 'LMS', 'Proposer un cours à son département', false)
ON CONFLICT (code) DO UPDATE SET module = EXCLUDED.module, label = EXCLUDED.label, sensitive = EXCLUDED.sensitive;
INSERT INTO unoa.role_permission(role_code, permission_code)
SELECT role.code, 'lms.propose' FROM unoa.access_role AS role
WHERE EXISTS (SELECT 1 FROM unoa.role_permission WHERE role_code = role.code AND permission_code = 'lms.write')
ON CONFLICT DO NOTHING;

INSERT INTO unoa.notification_event(code, module, variables, sensitive) VALUES
    ('lms.course_proposed', 'LMS', '{title}', false),
    ('lms.course_decided', 'LMS', '{title,decision}', false)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE unoa.course_request (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    code text NOT NULL CHECK (code ~ '^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$'),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
    summary text NOT NULL CHECK (length(btrim(summary)) BETWEEN 20 AND 4000),
    objectives text NOT NULL CHECK (length(btrim(objectives)) BETWEEN 10 AND 4000),
    audience text CHECK (audience IS NULL OR length(btrim(audience)) BETWEEN 1 AND 1000),
    expected_hours numeric(7, 2) CHECK (expected_hours IS NULL OR (expected_hours > 0 AND expected_hours < 100000)),
    language text NOT NULL CHECK (language ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
    state text NOT NULL DEFAULT 'submitted' CHECK (state IN ('submitted', 'accepted', 'declined', 'withdrawn')),
    decision_note text CHECK (decision_note IS NULL OR length(decision_note) <= 2000),
    course_id uuid REFERENCES unoa.course(id),
    proposed_by uuid NOT NULL REFERENCES unoa.account(id),
    decided_by uuid REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    decided_at timestamptz,
    CHECK (decided_by IS NULL OR decided_by <> proposed_by),
    CHECK ((state IN ('accepted', 'declined')) = (decided_at IS NOT NULL)),
    CHECK (state <> 'accepted' OR course_id IS NOT NULL)
);
CREATE INDEX course_request_scope ON unoa.course_request(scope_id, state);
CREATE UNIQUE INDEX course_request_pending ON unoa.course_request(scope_id, lower(code)) WHERE state = 'submitted';
