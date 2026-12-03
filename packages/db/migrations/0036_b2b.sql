-- Services to companies (module B2B), lot 029: tailored training, innovation
-- missions and applied research from a request to a signed agreement, invoices
-- tied to the agreement, sponsored employees, student projects, patronage and
-- scholarships, career fairs with virtual stands, impact indicators.

INSERT INTO unoa.permission(code, module, label, sensitive) VALUES
    ('b2b.read', 'B2B', 'Consulter les services aux entreprises', false),
    ('b2b.manage', 'B2B', 'Traiter demandes, propositions, projets, mécénat et forums', false),
    ('b2b.sign', 'B2B', 'Signer les conventions avec les entreprises pour l’établissement', true)
ON CONFLICT (code) DO UPDATE SET module = EXCLUDED.module, label = EXCLUDED.label, sensitive = EXCLUDED.sensitive;

INSERT INTO unoa.role_permission(role_code, permission_code)
SELECT role, permission FROM (VALUES
    ('institution_admin', 'b2b.read'), ('institution_admin', 'b2b.manage'), ('institution_admin', 'b2b.sign'),
    ('internship_officer', 'b2b.read'), ('internship_officer', 'b2b.manage'),
    ('short_manager', 'b2b.read'), ('short_manager', 'b2b.manage'),
    ('finance_officer', 'b2b.read'), ('dean', 'b2b.read'), ('department_head', 'b2b.read'), ('auditor', 'b2b.read')
) AS item(role, permission)
WHERE EXISTS (SELECT 1 FROM unoa.access_role WHERE code = item.role)
ON CONFLICT DO NOTHING;

INSERT INTO unoa.notification_event(code, module, variables, sensitive) VALUES
    ('b2b.proposal', 'B2B', '{title}', false),
    ('b2b.contract', 'B2B', '{title}', false),
    ('b2b.participant', 'B2B', '{title,company}', false),
    ('b2b.award', 'B2B', '{title,status}', true)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE unoa.b2b_request (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    company_id uuid NOT NULL REFERENCES unoa.company(id),
    kind text NOT NULL CHECK (kind IN ('training', 'innovation', 'research')),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 300),
    need text NOT NULL CHECK (length(btrim(need)) BETWEEN 20 AND 8000),
    participants integer CHECK (participants IS NULL OR participants BETWEEN 1 AND 10000),
    desired_start date,
    confidential boolean NOT NULL DEFAULT false,
    state text NOT NULL DEFAULT 'submitted' CHECK (state IN ('submitted', 'proposed', 'accepted', 'declined', 'cancelled')),
    created_by uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE unoa.b2b_proposal (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL REFERENCES unoa.b2b_request(id),
    version integer NOT NULL CHECK (version >= 1),
    program text NOT NULL CHECK (length(btrim(program)) BETWEEN 20 AND 20000),
    lines jsonb NOT NULL CHECK (jsonb_typeof(lines) = 'array' AND jsonb_array_length(lines) BETWEEN 1 AND 50),
    currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    total_minor bigint NOT NULL CHECK (total_minor > 0),
    max_participants integer CHECK (max_participants IS NULL OR max_participants BETWEEN 1 AND 10000),
    valid_until date NOT NULL,
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    author_id uuid NOT NULL REFERENCES unoa.account(id),
    state text NOT NULL DEFAULT 'sent' CHECK (state IN ('sent', 'accepted', 'declined', 'superseded')),
    decided_by uuid REFERENCES unoa.account(id),
    decided_at timestamptz,
    decision_note text CHECK (decision_note IS NULL OR length(decision_note) <= 2000),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (request_id, version)
);

CREATE TABLE unoa.b2b_contract (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id uuid NOT NULL UNIQUE REFERENCES unoa.b2b_request(id),
    proposal_id uuid NOT NULL REFERENCES unoa.b2b_proposal(id),
    company_id uuid NOT NULL REFERENCES unoa.company(id),
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    kind text NOT NULL CHECK (kind IN ('training', 'innovation', 'research')),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 300),
    terms text NOT NULL CHECK (length(btrim(terms)) BETWEEN 20 AND 40000),
    ip_clause text CHECK (ip_clause IS NULL OR length(btrim(ip_clause)) BETWEEN 10 AND 8000),
    data_access text CHECK (data_access IS NULL OR length(btrim(data_access)) BETWEEN 10 AND 8000),
    currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    total_minor bigint NOT NULL CHECK (total_minor > 0),
    max_participants integer,
    session_id uuid REFERENCES unoa.training_session(id),
    starts_on date NOT NULL,
    ends_on date NOT NULL CHECK (ends_on > starts_on),
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'active', 'completed', 'terminated')),
    funding text NOT NULL DEFAULT 'ok' CHECK (funding IN ('ok', 'interrupted')),
    funding_note text CHECK (funding_note IS NULL OR length(funding_note) <= 2000),
    company_signed_by uuid REFERENCES unoa.account(id),
    company_signed_at timestamptz,
    institution_signed_by uuid REFERENCES unoa.account(id),
    institution_signed_at timestamptz,
    created_by uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (kind <> 'research' OR (ip_clause IS NOT NULL AND data_access IS NOT NULL)),
    CHECK (state = 'draft' OR (company_signed_at IS NOT NULL AND institution_signed_at IS NOT NULL)),
    CHECK (company_signed_by IS NULL OR institution_signed_by IS NULL OR company_signed_by <> institution_signed_by)
);

CREATE TABLE unoa.b2b_invoice (
    invoice_id uuid PRIMARY KEY REFERENCES unoa.invoice(id),
    contract_id uuid NOT NULL REFERENCES unoa.b2b_contract(id)
);

CREATE TABLE unoa.b2b_participant (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id uuid NOT NULL REFERENCES unoa.b2b_contract(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    enrollment_id uuid REFERENCES unoa.short_enrollment(id),
    added_by uuid NOT NULL REFERENCES unoa.account(id),
    added_at timestamptz NOT NULL DEFAULT now(),
    accepted_at timestamptz,
    declined_at timestamptz,
    UNIQUE (contract_id, account_id),
    CHECK (accepted_at IS NULL OR declined_at IS NULL)
);

CREATE TABLE unoa.b2b_project (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id uuid NOT NULL REFERENCES unoa.b2b_contract(id),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 300),
    brief text NOT NULL CHECK (length(btrim(brief)) BETWEEN 20 AND 8000),
    confidential boolean NOT NULL,
    supervisor_id uuid NOT NULL REFERENCES unoa.account(id),
    state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'in_progress', 'delivered', 'evaluated')),
    created_by uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE unoa.b2b_project_member (
    project_id uuid NOT NULL REFERENCES unoa.b2b_project(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    added_by uuid NOT NULL REFERENCES unoa.account(id),
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (project_id, account_id)
);

CREATE TABLE unoa.b2b_deliverable (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES unoa.b2b_project(id),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 300),
    summary text NOT NULL CHECK (length(btrim(summary)) BETWEEN 10 AND 8000),
    url text CHECK (url IS NULL OR url ~ '^https://'),
    submitted_by uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER b2b_deliverable_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON unoa.b2b_deliverable FOR EACH STATEMENT EXECUTE FUNCTION unoa.reject_history_mutation();

CREATE TABLE unoa.b2b_project_review (
    project_id uuid NOT NULL REFERENCES unoa.b2b_project(id),
    party text NOT NULL CHECK (party IN ('company', 'academic')),
    reviewer_id uuid NOT NULL REFERENCES unoa.account(id),
    rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment text CHECK (comment IS NULL OR length(comment) <= 4000),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (project_id, party)
);
CREATE TRIGGER b2b_project_review_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON unoa.b2b_project_review FOR EACH STATEMENT EXECUTE FUNCTION unoa.reject_history_mutation();

CREATE TABLE unoa.b2b_sponsorship (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id uuid NOT NULL REFERENCES unoa.company(id),
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    kind text NOT NULL CHECK (kind IN ('patronage', 'sponsorship', 'scholarship')),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 300),
    criteria text CHECK (criteria IS NULL OR length(criteria) <= 4000),
    currency text NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    amount_minor bigint NOT NULL CHECK (amount_minor > 0),
    state text NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'interrupted', 'completed')),
    state_note text CHECK (state_note IS NULL OR length(state_note) <= 2000),
    company_confirmed_by uuid REFERENCES unoa.account(id),
    recorded_by uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE unoa.b2b_award (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sponsorship_id uuid NOT NULL REFERENCES unoa.b2b_sponsorship(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    amount_minor bigint NOT NULL CHECK (amount_minor > 0),
    reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 2000),
    decided_by uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK (decided_by <> account_id)
);
CREATE TRIGGER b2b_award_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON unoa.b2b_award FOR EACH STATEMENT EXECUTE FUNCTION unoa.reject_history_mutation();

CREATE TABLE unoa.career_event (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 3 AND 300),
    description text NOT NULL CHECK (length(btrim(description)) BETWEEN 10 AND 8000),
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
    online boolean NOT NULL DEFAULT true,
    place text CHECK (place IS NULL OR length(place) <= 500),
    state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'closed')),
    created_by uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE unoa.event_stand (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id uuid NOT NULL REFERENCES unoa.career_event(id),
    company_id uuid NOT NULL REFERENCES unoa.company(id),
    pitch text NOT NULL CHECK (length(btrim(pitch)) BETWEEN 10 AND 4000),
    meeting_url text CHECK (meeting_url IS NULL OR meeting_url ~ '^https://'),
    opportunities uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(opportunities) <= 20),
    state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'approved', 'refused')),
    decided_by uuid REFERENCES unoa.account(id),
    created_by uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (event_id, company_id)
);

CREATE TABLE unoa.event_registration (
    event_id uuid NOT NULL REFERENCES unoa.career_event(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (event_id, account_id)
);

CREATE TABLE unoa.stand_contact (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    stand_id uuid NOT NULL REFERENCES unoa.event_stand(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    message text NOT NULL CHECK (length(btrim(message)) BETWEEN 2 AND 2000),
    consent_statement text NOT NULL CHECK (length(btrim(consent_statement)) BETWEEN 10 AND 1000),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (stand_id, account_id)
);

-- Personal spaces now include B2B participation (sponsored employee, project member, scholarship holder).
CREATE OR REPLACE FUNCTION unoa.account_spaces(actor uuid) RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, unoa, pg_temp
AS $$
    SELECT array_remove(ARRAY[
        CASE WHEN EXISTS (SELECT 1 FROM unoa.offering_member WHERE account_id = actor AND role = 'learner' AND removed_at IS NULL) THEN 'learning' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.offering_member WHERE account_id = actor AND role IN ('teacher', 'tutor') AND removed_at IS NULL)
               OR EXISTS (SELECT 1 FROM unoa.teacher_profile WHERE account_id = actor)
               OR EXISTS (SELECT 1 FROM unoa.teacher_application WHERE applicant_id = actor) THEN 'teaching' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.application WHERE applicant_id = actor) THEN 'admission' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.student WHERE account_id = actor) THEN 'student' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.invoice WHERE account_id = actor) THEN 'finance' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.credential WHERE holder_id = actor) THEN 'documents' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.short_enrollment WHERE account_id = actor) THEN 'short' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.external_participation WHERE account_id = actor) THEN 'external' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.council_member WHERE account_id = actor) THEN 'councils' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.thesis_project WHERE author_id = actor)
               OR EXISTS (SELECT 1 FROM unoa.supervision WHERE account_id = actor AND ended_at IS NULL)
               OR EXISTS (SELECT 1 FROM unoa.defense_member WHERE account_id = actor) THEN 'thesis' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.doctoral_application WHERE account_id = actor) THEN 'doctorate' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.internship WHERE student_id = actor)
               OR EXISTS (SELECT 1 FROM unoa.internship_supervisor WHERE account_id = actor AND ended_at IS NULL) THEN 'internship' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.company_member WHERE account_id = actor AND removed_at IS NULL)
               OR EXISTS (SELECT 1 FROM unoa.company WHERE created_by = actor AND state <> 'closed') THEN 'company' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.career_profile WHERE account_id = actor)
               OR EXISTS (SELECT 1 FROM unoa.job_application WHERE account_id = actor) THEN 'career' END,
        CASE WHEN EXISTS (SELECT 1 FROM unoa.b2b_participant WHERE account_id = actor AND declined_at IS NULL)
               OR EXISTS (SELECT 1 FROM unoa.b2b_project_member WHERE account_id = actor)
               OR EXISTS (SELECT 1 FROM unoa.b2b_project WHERE supervisor_id = actor)
               OR EXISTS (SELECT 1 FROM unoa.b2b_award WHERE account_id = actor) THEN 'partnership' END
    ], NULL);
$$;
