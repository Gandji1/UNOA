-- Teaching studio (lot 030): a media library per scope so a teacher imports
-- documents, images, audio and video into the platform itself instead of
-- hosting them elsewhere; lessons may point at an imported file; a Word
-- document keeps its original copy and gains a readable version; lessons can
-- at last be modified and reordered, and the editor saves drafts on its own.

INSERT INTO unoa.permission(code, module, label, sensitive) VALUES
    ('lms.files', 'LMS', 'Importer et gérer les fichiers pédagogiques', false)
ON CONFLICT (code) DO UPDATE SET module = EXCLUDED.module, label = EXCLUDED.label, sensitive = EXCLUDED.sensitive;
INSERT INTO unoa.role_permission(role_code, permission_code)
SELECT role.code, 'lms.files' FROM unoa.access_role AS role
WHERE EXISTS (SELECT 1 FROM unoa.role_permission WHERE role_code = role.code AND permission_code = 'lms.write')
ON CONFLICT DO NOTHING;

CREATE TABLE unoa.lesson_asset (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    kind text NOT NULL CHECK (kind IN ('document', 'image', 'audio', 'video', 'slides', 'captions')),
    format text NOT NULL CHECK (format IN ('pdf', 'docx', 'pptx', 'odt', 'png', 'jpg', 'webp', 'svg', 'mp3', 'ogg', 'mp4', 'webm', 'vtt', 'txt', 'csv')),
    filename text NOT NULL CHECK (length(btrim(filename)) BETWEEN 1 AND 200),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 200),
    alt_text text CHECK (alt_text IS NULL OR length(btrim(alt_text)) BETWEEN 3 AND 400),
    size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 209715200),
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    content bytea NOT NULL,
    extracted text CHECK (extracted IS NULL OR length(extracted) <= 400000),
    extraction text NOT NULL DEFAULT 'none' CHECK (extraction IN ('none', 'text', 'embedded', 'failed')),
    rights text NOT NULL CHECK (length(btrim(rights)) BETWEEN 1 AND 500),
    uploaded_by uuid NOT NULL REFERENCES unoa.account(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    archived_at timestamptz
);
CREATE INDEX lesson_asset_scope ON unoa.lesson_asset(scope_id, kind) WHERE archived_at IS NULL;
CREATE UNIQUE INDEX lesson_asset_unique ON unoa.lesson_asset(scope_id, sha256) WHERE archived_at IS NULL;

-- A lesson points either at an imported file or at an external address.
ALTER TABLE unoa.lesson ADD COLUMN asset_id uuid REFERENCES unoa.lesson_asset(id);
ALTER TABLE unoa.lesson ADD COLUMN captions_asset_id uuid REFERENCES unoa.lesson_asset(id);
-- The original media rule is an unnamed table check: find it by its text.
DO $$
DECLARE
    name text;
BEGIN
    SELECT conname INTO STRICT name FROM pg_constraint
    WHERE conrelid = 'unoa.lesson'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%media_url IS NOT NULL%' AND pg_get_constraintdef(oid) LIKE '%''link''%';
    EXECUTE format('ALTER TABLE unoa.lesson DROP CONSTRAINT %I', name);
END;
$$;
ALTER TABLE unoa.lesson ADD CONSTRAINT lesson_media_present
    CHECK (kind NOT IN ('video', 'audio', 'document') OR media_url IS NOT NULL OR asset_id IS NOT NULL);
ALTER TABLE unoa.lesson ADD CONSTRAINT lesson_link_address CHECK (kind <> 'link' OR media_url IS NOT NULL);

-- Space used by a scope's library, for the quota shown to the teacher.
CREATE FUNCTION unoa.asset_usage(target uuid) RETURNS bigint
LANGUAGE sql STABLE SET search_path = pg_catalog, unoa, pg_temp
AS $$
    SELECT coalesce(sum(size_bytes), 0)::bigint FROM unoa.lesson_asset WHERE scope_id = target AND archived_at IS NULL;
$$;

-- Autosave of the lesson being written: one slot per author and version.
CREATE TABLE unoa.lesson_draft (
    version_id uuid NOT NULL REFERENCES unoa.course_version(id),
    author_id uuid NOT NULL REFERENCES unoa.account(id),
    lesson_id uuid REFERENCES unoa.lesson(id),
    title text CHECK (title IS NULL OR length(title) <= 200),
    body text CHECK (body IS NULL OR length(body) <= 60000),
    saved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (version_id, author_id)
);
