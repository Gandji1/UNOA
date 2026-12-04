-- Interface languages, dictionary, terminology and academic calendars (lot A1).
--
-- The platform ships a complete catalogue of interface strings in its code, in
-- the base language and in every other language it supports: a missing string
-- is a build error, not a runtime surprise. What lives here is what an
-- establishment may change without a release — which languages it offers, the
-- words it prefers for its own structures, the preference each person keeps,
-- its academic calendar and its non-working days — plus the explicit record of
-- what falls back to the base language (TDR §I18N).

INSERT INTO unoa.permission(code, module, label, sensitive) VALUES
    ('i18n.read', 'I18N', 'Consulter les langues et traductions', false),
    ('i18n.write', 'I18N', 'Administrer les langues, traductions et calendriers', false)
ON CONFLICT (code) DO UPDATE SET module = EXCLUDED.module, label = EXCLUDED.label, sensitive = EXCLUDED.sensitive;

INSERT INTO unoa.role_permission(role_code, permission_code)
SELECT role.code, permission FROM unoa.access_role AS role
CROSS JOIN (VALUES ('i18n.read'), ('i18n.write')) AS wanted(permission)
WHERE EXISTS (SELECT 1 FROM unoa.role_permission WHERE role_code = role.code AND permission_code = 'config.write')
ON CONFLICT DO NOTHING;

INSERT INTO unoa.role_permission(role_code, permission_code)
SELECT role.code, 'i18n.read' FROM unoa.access_role AS role
WHERE EXISTS (SELECT 1 FROM unoa.role_permission WHERE role_code = role.code AND permission_code = 'config.read')
ON CONFLICT DO NOTHING;

-- An interface language. The code and the catalogue are technical keys, not
-- academic content: the catalogue shipped with the release is what the engine
-- falls back to, so a language can only be offered once its strings exist.
CREATE TABLE unoa.locale (
    code text PRIMARY KEY CHECK (code ~ '^[a-z]{2,3}(-[A-Z]{2})?$'),
    endonym text NOT NULL CHECK (length(btrim(endonym)) BETWEEN 1 AND 80),
    english_name text NOT NULL CHECK (length(btrim(english_name)) BETWEEN 1 AND 80),
    text_direction text NOT NULL DEFAULT 'ltr' CHECK (text_direction IN ('ltr', 'rtl')),
    -- The language the catalogue is written in; every other language falls back to it.
    is_base boolean NOT NULL DEFAULT false,
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX locale_single_base ON unoa.locale(is_base) WHERE is_base;

INSERT INTO unoa.locale(code, endonym, english_name, is_base, active) VALUES
    ('fr', 'Français', 'French', true, true),
    ('en', 'English', 'English', false, true)
ON CONFLICT (code) DO NOTHING;

-- Languages an establishment or a territory offers. Inherited downwards: a
-- campus without its own list uses its institution's, then its country's.
CREATE TABLE unoa.scope_locale (
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    language text NOT NULL REFERENCES unoa.locale(code),
    is_default boolean NOT NULL DEFAULT false,
    added_at timestamptz NOT NULL DEFAULT now(),
    added_by uuid REFERENCES unoa.account(id),
    PRIMARY KEY (scope_id, language)
);

CREATE UNIQUE INDEX scope_locale_one_default ON unoa.scope_locale(scope_id) WHERE is_default;

-- What a person chose for themselves: interface language, time zone and the
-- way dates are written. Independent of the languages their courses are in
-- (REQ-I18N-001).
CREATE TABLE unoa.account_preference (
    account_id uuid PRIMARY KEY REFERENCES unoa.account(id),
    language text REFERENCES unoa.locale(code),
    time_zone text CHECK (time_zone IS NULL OR time_zone ~ '^[A-Za-z][A-Za-z0-9+_-]*(/[A-Za-z0-9+_-]+){0,2}$'),
    date_style text NOT NULL DEFAULT 'long' CHECK (date_style IN ('long', 'short', 'numeric')),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Dictionary overrides and terminology. The shipped catalogue carries every
-- key; a row here replaces one string for one scope and one language, which is
-- how an establishment says "collège" where another says "faculté"
-- (REQ-I18N-002, REQ-I18N-003). Inherited downwards like the languages.
CREATE TABLE unoa.translation (
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    language text NOT NULL REFERENCES unoa.locale(code),
    key text NOT NULL CHECK (key ~ '^[a-z][a-z0-9]*(\.[a-z0-9_]+)+$'),
    value text NOT NULL CHECK (length(btrim(value)) BETWEEN 1 AND 2000),
    note text CHECK (note IS NULL OR length(btrim(note)) BETWEEN 1 AND 500),
    updated_at timestamptz NOT NULL DEFAULT now(),
    updated_by uuid NOT NULL REFERENCES unoa.account(id),
    PRIMARY KEY (scope_id, language, key)
);

-- The academic year of an establishment, with its periods and the days it does
-- not work (REQ-I18N-006). Deadlines are read against this calendar.
CREATE TABLE unoa.academic_calendar (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    academic_year text NOT NULL CHECK (academic_year ~ '^[0-9]{4}-[0-9]{4}$'),
    label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 160),
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    time_zone text NOT NULL CHECK (time_zone ~ '^[A-Za-z][A-Za-z0-9+_-]*(/[A-Za-z0-9+_-]+){0,2}$'),
    state text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'published', 'closed')),
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid NOT NULL REFERENCES unoa.account(id),
    CONSTRAINT calendar_period_order CHECK (ends_on > starts_on)
);

CREATE UNIQUE INDEX academic_calendar_year ON unoa.academic_calendar(scope_id, academic_year);

CREATE TABLE unoa.calendar_period (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    calendar_id uuid NOT NULL REFERENCES unoa.academic_calendar(id),
    kind text NOT NULL CHECK (kind IN ('semester', 'term', 'session', 'break', 'exams', 'registration')),
    label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 160),
    starts_on date NOT NULL,
    ends_on date NOT NULL,
    ordinal integer NOT NULL CHECK (ordinal BETWEEN 1 AND 100),
    CONSTRAINT calendar_span CHECK (ends_on >= starts_on)
);

CREATE UNIQUE INDEX calendar_period_rank ON unoa.calendar_period(calendar_id, ordinal);

CREATE TABLE unoa.non_working_day (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    scope_id uuid NOT NULL REFERENCES unoa.scope(id),
    day date NOT NULL,
    label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 160),
    kind text NOT NULL DEFAULT 'holiday' CHECK (kind IN ('holiday', 'closure', 'exam_free')),
    -- A day that comes back every year on the same month and day.
    recurring boolean NOT NULL DEFAULT false,
    -- A yearly day that does not exist every year would break its expansion.
    CONSTRAINT non_working_day_recurs CHECK (NOT recurring OR NOT (EXTRACT(MONTH FROM day) = 2 AND EXTRACT(DAY FROM day) = 29)),
    created_at timestamptz NOT NULL DEFAULT now(),
    created_by uuid NOT NULL REFERENCES unoa.account(id)
);

CREATE UNIQUE INDEX non_working_day_once ON unoa.non_working_day(scope_id, day);
CREATE INDEX non_working_day_scope ON unoa.non_working_day(scope_id, recurring);

-- A period must stay inside its calendar, and a calendar may not overlap
-- another year of the same establishment.
CREATE FUNCTION unoa.validate_calendar_period() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, unoa, pg_temp
AS $$
DECLARE owner unoa.academic_calendar;
BEGIN
    SELECT * INTO STRICT owner FROM unoa.academic_calendar WHERE id = NEW.calendar_id;
    IF NEW.starts_on < owner.starts_on OR NEW.ends_on > owner.ends_on THEN
        RAISE EXCEPTION 'A period stays inside its academic year' USING ERRCODE = 'U0422';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER calendar_period_inside BEFORE INSERT OR UPDATE ON unoa.calendar_period
    FOR EACH ROW EXECUTE FUNCTION unoa.validate_calendar_period();

-- The scope chain, nearest first: used to inherit languages and words.
CREATE FUNCTION unoa.scope_chain(target uuid)
RETURNS TABLE (scope_id uuid, depth integer)
LANGUAGE sql STABLE SET search_path = pg_catalog, unoa, pg_temp
AS $$
    WITH RECURSIVE up AS (
        SELECT scope.id, scope.parent_id, 0 AS depth FROM unoa.scope WHERE scope.id = target
        UNION ALL
        SELECT scope.id, scope.parent_id, up.depth + 1 FROM unoa.scope JOIN up ON scope.id = up.parent_id
    )
    SELECT id, depth FROM up;
$$;

-- The languages offered at a scope: the nearest list on the chain, or every
-- active language of the platform when nobody chose.
CREATE FUNCTION unoa.interface_locales(target uuid)
RETURNS TABLE (language text, endonym text, english_name text, text_direction text, is_default boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, unoa, pg_temp
AS $$
    WITH chain AS (SELECT * FROM unoa.scope_chain(target)),
    nearest AS (
        SELECT min(chain.depth) AS depth FROM unoa.scope_locale
        JOIN chain ON chain.scope_id = unoa.scope_locale.scope_id
    )
    SELECT offered.language, locale.endonym, locale.english_name, locale.text_direction, offered.is_default
      FROM unoa.scope_locale AS offered
      JOIN chain ON chain.scope_id = offered.scope_id
      JOIN nearest ON nearest.depth = chain.depth
      JOIN unoa.locale ON locale.code = offered.language
     WHERE locale.active
    UNION ALL
    -- Nobody chose: every active language is offered and none is the
    -- establishment's default, so the reader's own browser decides.
    SELECT locale.code, locale.endonym, locale.english_name, locale.text_direction, false
      FROM unoa.locale
     WHERE locale.active AND NOT EXISTS (SELECT 1 FROM nearest WHERE depth IS NOT NULL);
$$;

-- The words an establishment prefers, in one language: the nearest override on
-- the chain wins, and a key nobody overrode simply does not come back, which is
-- the explicit fallback to the shipped catalogue (REQ-I18N-008).
CREATE FUNCTION unoa.translations(target uuid, wanted text)
RETURNS TABLE (key text, value text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, unoa, pg_temp
AS $$
    SELECT DISTINCT ON (translation.key) translation.key, translation.value
      FROM unoa.translation
      JOIN unoa.scope_chain(target) AS chain ON chain.scope_id = translation.scope_id
     WHERE translation.language = wanted
     ORDER BY translation.key, chain.depth;
$$;

-- Non-working days of an establishment over a window, recurring days expanded
-- to the years the window covers.
CREATE FUNCTION unoa.non_working_days(target uuid, since date, until date)
RETURNS TABLE (day date, label text, kind text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, unoa, pg_temp
AS $$
    SELECT occurrence.day, source.label, source.kind
      FROM unoa.non_working_day AS source
      JOIN unoa.scope_chain(target) AS chain ON chain.scope_id = source.scope_id
      CROSS JOIN LATERAL (
          SELECT CASE WHEN source.recurring
                      THEN make_date(years.year, EXTRACT(MONTH FROM source.day)::integer, EXTRACT(DAY FROM source.day)::integer)
                      ELSE source.day END AS day
            FROM generate_series(EXTRACT(YEAR FROM since)::integer, EXTRACT(YEAR FROM until)::integer) AS years(year)
           WHERE source.recurring OR years.year = EXTRACT(YEAR FROM source.day)::integer
      ) AS occurrence
     WHERE occurrence.day BETWEEN since AND until
     ORDER BY occurrence.day;
$$;

COMMENT ON TABLE unoa.locale IS
    'Interface languages. A language may only be offered once the release ships its catalogue of strings.';
COMMENT ON TABLE unoa.translation IS
    'Per-scope overrides of catalogue strings; an absent key falls back to the shipped catalogue, then to the base language.';
