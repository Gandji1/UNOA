-- University conference room (lot 032): the platform no longer hands out a bare
-- link. It holds the room itself — who may enter, who asks to speak, the
-- questions and their answers, the written exchanges and the moderation — and
-- keeps the recording with the course once the session is over. The video and
-- audio streams stay with the configured provider; everything around them is
-- UNOA's, so access and traces never leave the institution.

ALTER TABLE unoa.live_session ADD COLUMN lobby boolean NOT NULL DEFAULT false;
ALTER TABLE unoa.live_session ADD COLUMN questions_open boolean NOT NULL DEFAULT true;
ALTER TABLE unoa.live_session ADD COLUMN chat_open boolean NOT NULL DEFAULT true;
ALTER TABLE unoa.live_session ADD COLUMN replay_asset_id uuid REFERENCES unoa.lesson_asset(id);
ALTER TABLE unoa.live_session ADD COLUMN started_at timestamptz;
ALTER TABLE unoa.live_session ADD COLUMN ended_at timestamptz;

-- Admission to the room: a waiting participant is let in, refused or removed.
CREATE TABLE unoa.live_admission (
    session_id uuid NOT NULL REFERENCES unoa.live_session(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    state text NOT NULL DEFAULT 'waiting' CHECK (state IN ('waiting', 'admitted', 'refused', 'removed')),
    reason text CHECK (reason IS NULL OR length(btrim(reason)) BETWEEN 1 AND 500),
    decided_by uuid REFERENCES unoa.account(id),
    requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    decided_at timestamptz,
    PRIMARY KEY (session_id, account_id),
    CHECK (state = 'waiting' OR decided_by IS NOT NULL),
    CHECK (state NOT IN ('refused', 'removed') OR reason IS NOT NULL)
);

-- Asking to speak, and the moderator granting or ending the turn.
CREATE TABLE unoa.live_hand (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES unoa.live_session(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    note text CHECK (note IS NULL OR length(btrim(note)) BETWEEN 1 AND 300),
    state text NOT NULL DEFAULT 'raised' CHECK (state IN ('raised', 'speaking', 'done', 'declined')),
    decided_by uuid REFERENCES unoa.account(id),
    raised_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    decided_at timestamptz
);
CREATE UNIQUE INDEX live_hand_open ON unoa.live_hand(session_id, account_id) WHERE state IN ('raised', 'speaking');

CREATE TABLE unoa.live_question (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES unoa.live_session(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    body text NOT NULL CHECK (length(btrim(body)) BETWEEN 2 AND 2000),
    answer text CHECK (answer IS NULL OR length(btrim(answer)) BETWEEN 1 AND 4000),
    answered_by uuid REFERENCES unoa.account(id),
    answered_at timestamptz,
    hidden_at timestamptz,
    hidden_by uuid REFERENCES unoa.account(id),
    hidden_reason text CHECK (hidden_reason IS NULL OR length(btrim(hidden_reason)) BETWEEN 1 AND 500),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK ((answer IS NULL) = (answered_at IS NULL)),
    CHECK ((hidden_at IS NULL) = (hidden_by IS NULL))
);
CREATE INDEX live_question_session ON unoa.live_question(session_id, created_at);

CREATE TABLE unoa.live_question_vote (
    question_id uuid NOT NULL REFERENCES unoa.live_question(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (question_id, account_id)
);

CREATE TABLE unoa.live_message (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id uuid NOT NULL REFERENCES unoa.live_session(id),
    account_id uuid NOT NULL REFERENCES unoa.account(id),
    body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
    hidden_at timestamptz,
    hidden_by uuid REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CHECK ((hidden_at IS NULL) = (hidden_by IS NULL))
);
CREATE INDEX live_message_session ON unoa.live_message(session_id, created_at);

-- Written exchanges of a session are kept as they were said; moderation hides, never rewrites.
CREATE FUNCTION unoa.reject_live_rewrite() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, unoa, pg_temp
AS $$
BEGIN
    IF TG_OP = 'DELETE' OR TG_OP = 'TRUNCATE' THEN
        RAISE EXCEPTION 'A live exchange is kept' USING ERRCODE = '23514';
    END IF;
    IF NEW.body IS DISTINCT FROM OLD.body OR NEW.account_id IS DISTINCT FROM OLD.account_id THEN
        RAISE EXCEPTION 'A live exchange is never rewritten' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER live_message_kept BEFORE UPDATE OR DELETE ON unoa.live_message FOR EACH ROW EXECUTE FUNCTION unoa.reject_live_rewrite();
CREATE TRIGGER live_message_kept_all BEFORE TRUNCATE ON unoa.live_message FOR EACH STATEMENT EXECUTE FUNCTION unoa.reject_history_mutation();
CREATE TRIGGER live_question_kept BEFORE UPDATE OR DELETE ON unoa.live_question FOR EACH ROW EXECUTE FUNCTION unoa.reject_live_rewrite();
CREATE TRIGGER live_question_kept_all BEFORE TRUNCATE ON unoa.live_question FOR EACH STATEMENT EXECUTE FUNCTION unoa.reject_history_mutation();

INSERT INTO unoa.notification_event(code, module, variables, sensitive) VALUES
    ('live.started', 'LIVE', '{title}', false)
ON CONFLICT (code) DO NOTHING;
