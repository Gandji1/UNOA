-- Recherche globale (palier A, lot A2).
--
-- Il n'existe volontairement aucune table d'index. Chaque branche lit la table
-- du module et réutilise la permission de lecture de ce module : un résultat ne
-- peut donc ni survivre à l'enregistrement qu'il désigne, ni le contredire, ni
-- laisser voir ce que le lecteur n'a pas le droit de voir. Le coût est une
-- requête sur plusieurs tables ; le gain est l'absence de seconde source de
-- vérité à resynchroniser.

-- La normalisation Unicode employée ci-dessous exige une base en UTF8. Une
-- plateforme qui sert des langues à diacritiques ne peut pas tenir sur un autre
-- encodage : l'exigence est posée ici, avec un message lisible, plutôt que
-- laissée implicite jusqu'à la première recherche.
DO $$
BEGIN
    IF (SELECT pg_encoding_to_char(encoding) FROM pg_database WHERE datname = current_database()) <> 'UTF8' THEN
        RAISE EXCEPTION 'La base UNOA doit être encodée en UTF8 (trouvé : %)',
            (SELECT pg_encoding_to_char(encoding) FROM pg_database WHERE datname = current_database());
    END IF;
END
$$;

-- Repli des accents et de la casse. IMMUTABLE pour que les index d'expression
-- ci-dessous soient possibles. La configuration « simple » est retenue parce
-- que le catalogue est multilingue : aucun analyseur morphologique unique ne
-- convient à toutes les langues offertes par la plateforme.
--
-- La décomposition Unicode puis le retrait des marques combinantes traitent
-- tous les diacritiques d'un coup, qu'ils soient saisis sous forme composée
-- (« é », U+00E9) ou décomposée (« é », e + U+0301) : les deux saisies se
-- trouvent l'une l'autre. Une liste de caractères écrite à la main ne couvrirait
-- ni la seconde forme ni les langues que l'établissement ajoutera.
CREATE FUNCTION unoa.fold(value text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
SET search_path = pg_catalog
AS $$
    SELECT regexp_replace(
        normalize(replace(replace(replace(lower(value), 'œ', 'oe'), 'æ', 'ae'), 'ß', 'ss'), NFD),
        '[\u0300-\u036F]', '', 'g');
$$;

CREATE FUNCTION unoa.searchable(a text, b text DEFAULT NULL, c text DEFAULT NULL, d text DEFAULT NULL)
RETURNS tsvector
LANGUAGE sql IMMUTABLE PARALLEL SAFE
SET search_path = pg_catalog, unoa
AS $$
    SELECT to_tsvector('simple', unoa.fold(
        coalesce(a, '') || ' ' || coalesce(b, '') || ' ' || coalesce(c, '') || ' ' || coalesce(d, '')));
$$;

-- La phrase du lecteur. `websearch_to_tsquery` accepte les guillemets et le
-- mot « or » sans jamais lever d'erreur de syntaxe sur une saisie libre.
CREATE FUNCTION unoa.search_terms(phrase text) RETURNS tsquery
LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
SET search_path = pg_catalog, unoa
AS $$
    SELECT websearch_to_tsquery('simple', unoa.fold(phrase));
$$;

-- Les portées où le lecteur détient cette permission, maintenant.
--
-- C'est la même règle que `unoa.has_scope_permission`, lue dans l'autre sens :
-- celle-ci remonte les ascendants d'une ressource connue, celle-là descend les
-- habilitations vers les portées atteintes. La recette vérifie que les deux
-- fonctions concordent sur toutes les portées, afin qu'aucune des deux ne
-- dérive de l'autre.
CREATE FUNCTION unoa.readable_scopes(reader uuid, needed text)
RETURNS TABLE (scope_id uuid)
LANGUAGE sql STABLE
SET search_path = pg_catalog, unoa
AS $$
    WITH RECURSIVE granted AS (
        SELECT assignment.scope_id, assignment.include_descendants
        FROM unoa.role_grant AS assignment
        JOIN unoa.account AS holder ON holder.id = assignment.account_id
        JOIN unoa.role_permission AS allowed ON allowed.role_code = assignment.role_code
        WHERE assignment.account_id = reader
          AND holder.disabled_at IS NULL
          AND allowed.permission_code = needed
          AND assignment.effective_from <= statement_timestamp()
          AND (assignment.effective_until IS NULL OR statement_timestamp() < assignment.effective_until)
          AND assignment.revoked_at IS NULL
    ), spread AS (
        SELECT granted.scope_id AS id, granted.include_descendants FROM granted
        UNION
        SELECT child.id, parent.include_descendants
        FROM unoa.scope AS child
        JOIN spread AS parent ON child.parent_id = parent.id
        WHERE parent.include_descendants
    )
    SELECT DISTINCT id FROM spread;
$$;

REVOKE EXECUTE ON FUNCTION unoa.readable_scopes(uuid, text) FROM PUBLIC;

-- Index d'expression : une recherche ne balaie pas les tables.
CREATE INDEX program_search ON unoa.program USING gin (unoa.searchable(title, code));
CREATE INDEX course_search ON unoa.course USING gin (unoa.searchable(title, code, description));
CREATE INDEX lesson_search ON unoa.lesson USING gin (unoa.searchable(title));
CREATE INDEX teaching_unit_search ON unoa.teaching_unit USING gin (unoa.searchable(title, code));
CREATE INDEX company_search ON unoa.company USING gin (unoa.searchable(name, sector, city, registration_number));
CREATE INDEX job_opening_search ON unoa.job_opening USING gin (unoa.searchable(title, discipline, level));
CREATE INDEX live_session_search ON unoa.live_session USING gin (unoa.searchable(title));
CREATE INDEX agenda_item_search ON unoa.agenda_item USING gin (unoa.searchable(title));
CREATE INDEX council_decision_search ON unoa.council_decision USING gin (unoa.searchable(text));
CREATE INDEX account_search ON unoa.account USING gin (unoa.searchable(display_name, email));
CREATE INDEX account_name_search ON unoa.account USING gin (unoa.searchable(display_name));
CREATE INDEX student_search ON unoa.student USING gin (unoa.searchable(matricule));
CREATE INDEX credential_search ON unoa.credential USING gin (unoa.searchable(number));
CREATE INDEX org_unit_search ON unoa.org_unit USING gin (unoa.searchable(code));
CREATE INDEX scope_label_search ON unoa.scope USING gin (unoa.searchable(label));

-- Les natures que la barre de recherche sait produire. Le libellé affiché est
-- traduit par l'interface : la base ne porte aucun texte d'écran.
CREATE TABLE unoa.search_kind (
    code text PRIMARY KEY CHECK (code ~ '^[a-z][a-z0-9_]{0,30}$'),
    permission_code text NOT NULL REFERENCES unoa.permission(code),
    ordinal integer NOT NULL UNIQUE CHECK (ordinal > 0)
);

INSERT INTO unoa.permission(code) VALUES
    ('catalog.read'), ('lms.read'), ('org.read'), ('ent.read'), ('tea.read'),
    ('gov.read'), ('cred.read'), ('sis.read'), ('iam.read')
ON CONFLICT DO NOTHING;

INSERT INTO unoa.search_kind(code, permission_code, ordinal) VALUES
    ('program', 'catalog.read', 1),
    ('unit', 'catalog.read', 2),
    ('course', 'lms.read', 3),
    ('lesson', 'lms.read', 4),
    ('session', 'lms.read', 5),
    ('structure', 'org.read', 6),
    ('person', 'iam.read', 7),
    ('student', 'sis.read', 8),
    ('credential', 'cred.read', 9),
    ('decision', 'gov.read', 10),
    ('company', 'ent.read', 11),
    ('job', 'tea.read', 12);

-- La recherche. SECURITY DEFINER comme les autres modèles de lecture : la
-- fonction porte elle-même le contrôle d'habilitation, ce qui évite d'ouvrir en
-- SELECT une douzaine de tables au rôle web.
CREATE FUNCTION unoa.search_all(reader uuid, phrase text, wanted text[], max_rows integer)
RETURNS TABLE (kind text, entity_id uuid, scope_id uuid, scope_label text,
               title text, subtitle text, href text, rank real, happened_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, unoa, pg_temp
AS $$
    WITH asked AS (
        SELECT unoa.search_terms(phrase) AS terms,
               least(greatest(coalesce(max_rows, 20), 1), 100) AS ceiling,
               CASE WHEN wanted IS NULL OR cardinality(wanted) = 0 THEN NULL ELSE wanted END AS kinds
    ),
    -- Une évaluation par permission, et non une par ligne examinée.
    rights AS (
        SELECT kind.code, kind.permission_code, allowed.scope_id
        FROM asked
        CROSS JOIN unoa.search_kind AS kind
        CROSS JOIN LATERAL unoa.readable_scopes(reader, kind.permission_code) AS allowed
        WHERE asked.kinds IS NULL OR kind.code = ANY (asked.kinds)
    ),
    may AS (
        SELECT DISTINCT code, scope_id FROM rights
    ),
    found AS (
        SELECT 'program' AS kind, program.id AS entity_id, program.institution_id AS scope_id,
               program.title, program.code AS subtitle,
               '/administration/catalogue?program=' || program.id AS href,
               ts_rank(unoa.searchable(program.title, program.code), asked.terms) AS rank,
               program.created_at AS happened_at
        FROM asked
        CROSS JOIN unoa.program
        JOIN may ON may.code = 'program' AND may.scope_id = program.institution_id
        WHERE unoa.searchable(program.title, program.code) @@ asked.terms

        UNION ALL
        SELECT 'unit', unit.id, program.institution_id, unit.title, unit.code,
               '/administration/catalogue?version=' || unit.version_id,
               ts_rank(unoa.searchable(unit.title, unit.code), asked.terms),
               program.created_at
        FROM asked
        CROSS JOIN unoa.teaching_unit AS unit
        JOIN unoa.program_version AS version ON version.id = unit.version_id
        JOIN unoa.program ON program.id = version.program_id
        JOIN may ON may.code = 'unit' AND may.scope_id = program.institution_id
        WHERE unoa.searchable(unit.title, unit.code) @@ asked.terms

        UNION ALL
        SELECT 'course', course.id, course.institution_id, course.title, course.code,
               '/administration/cours?course=' || course.id,
               ts_rank(unoa.searchable(course.title, course.code, course.description), asked.terms),
               course.created_at
        FROM asked
        CROSS JOIN unoa.course
        JOIN may ON may.code = 'course' AND may.scope_id = course.institution_id
        WHERE unoa.searchable(course.title, course.code, course.description) @@ asked.terms

        UNION ALL
        SELECT 'lesson', lesson.id, course.institution_id, lesson.title, course.title,
               '/administration/cours?version=' || lesson.version_id,
               ts_rank(unoa.searchable(lesson.title), asked.terms), course.created_at
        FROM asked
        CROSS JOIN unoa.lesson
        JOIN unoa.course_version AS version ON version.id = lesson.version_id
        JOIN unoa.course ON course.id = version.course_id
        JOIN may ON may.code = 'lesson' AND may.scope_id = course.institution_id
        WHERE unoa.searchable(lesson.title) @@ asked.terms

        UNION ALL
        SELECT 'session', session.id, offering.owner_scope_id, session.title, offering.label,
               '/apprendre/' || offering.id || '/seances/' || session.id,
               ts_rank(unoa.searchable(session.title), asked.terms), session.starts_at
        FROM asked
        CROSS JOIN unoa.live_session AS session
        JOIN unoa.course_offering AS offering ON offering.id = session.offering_id
        JOIN may ON may.code = 'session' AND may.scope_id = offering.owner_scope_id
        WHERE unoa.searchable(session.title) @@ asked.terms

        UNION ALL
        SELECT 'structure', unit.scope_id, unit.scope_id, scope.label, unit.code,
               '/administration/structures?scope=' || unit.scope_id,
               ts_rank(unoa.searchable(scope.label), asked.terms)
                 + ts_rank(unoa.searchable(unit.code), asked.terms),
               unit.created_at
        FROM asked
        CROSS JOIN unoa.org_unit AS unit
        JOIN unoa.scope ON scope.id = unit.scope_id
        JOIN may ON may.code = 'structure' AND may.scope_id = unit.scope_id
        WHERE unoa.searchable(scope.label) @@ asked.terms OR unoa.searchable(unit.code) @@ asked.terms

        -- Une personne est visible du lecteur qui administre une portée où
        -- cette personne détient une habilitation : la même règle que la
        -- console des accès.
        UNION ALL
        SELECT DISTINCT ON (holder.id)
               'person', holder.id, grant_scope.scope_id, holder.display_name, holder.email,
               '/administration/acces?compte=' || holder.id,
               ts_rank(unoa.searchable(holder.display_name, holder.email), asked.terms),
               holder.created_at
        FROM asked
        CROSS JOIN unoa.account AS holder
        JOIN unoa.role_grant AS grant_scope ON grant_scope.account_id = holder.id
             AND grant_scope.revoked_at IS NULL
        JOIN may ON may.code = 'person' AND may.scope_id = grant_scope.scope_id
        WHERE holder.display_name IS NOT NULL
          AND unoa.searchable(holder.display_name, holder.email) @@ asked.terms

        UNION ALL
        SELECT 'student', student.id, student.institution_id,
               coalesce(holder.display_name, student.matricule), student.matricule,
               '/administration/scolarite?etudiant=' || student.id,
               ts_rank(unoa.searchable(student.matricule), asked.terms)
                 + ts_rank(unoa.searchable(holder.display_name), asked.terms),
               student.created_at
        FROM asked
        CROSS JOIN unoa.student
        JOIN unoa.account AS holder ON holder.id = student.account_id
        JOIN may ON may.code = 'student' AND may.scope_id = student.institution_id
        WHERE unoa.searchable(student.matricule) @@ asked.terms
           OR unoa.searchable(holder.display_name) @@ asked.terms

        UNION ALL
        SELECT 'credential', credential.id, kind.scope_id, credential.number, kind.label,
               '/documents?scope=' || kind.scope_id,
               ts_rank(unoa.searchable(credential.number), asked.terms), credential.created_at
        FROM asked
        CROSS JOIN unoa.credential
        JOIN unoa.credential_type AS kind ON kind.id = credential.type_id
        JOIN may ON may.code = 'credential' AND may.scope_id = kind.scope_id
        WHERE unoa.searchable(credential.number) @@ asked.terms

        UNION ALL
        SELECT 'decision', decision.id, council.scope_id, item.title, decision.outcome,
               '/administration/gouvernance?seance=' || meeting.id,
               ts_rank(unoa.searchable(item.title), asked.terms)
                 + ts_rank(unoa.searchable(decision.text), asked.terms),
               decision.recorded_at
        FROM asked
        CROSS JOIN unoa.council_decision AS decision
        JOIN unoa.agenda_item AS item ON item.id = decision.item_id
        JOIN unoa.meeting ON meeting.id = item.meeting_id
        JOIN unoa.council ON council.id = meeting.council_id
        JOIN may ON may.code = 'decision' AND may.scope_id = council.scope_id
        WHERE unoa.searchable(item.title) @@ asked.terms OR unoa.searchable(decision.text) @@ asked.terms

        UNION ALL
        SELECT 'company', company.id, company.scope_id, company.name,
               concat_ws(' · ', company.sector, company.city),
               '/administration/entreprises?scope=' || company.scope_id,
               ts_rank(unoa.searchable(company.name, company.sector, company.city,
                                                 company.registration_number), asked.terms),
               company.created_at
        FROM asked
        CROSS JOIN unoa.company
        JOIN may ON may.code = 'company' AND may.scope_id = company.scope_id
        WHERE unoa.searchable(company.name, company.sector, company.city,
                                        company.registration_number) @@ asked.terms

        UNION ALL
        SELECT 'job', opening.id, opening.scope_id, opening.title,
               concat_ws(' · ', opening.discipline, opening.level),
               '/administration/enseignants?scope=' || opening.scope_id,
               ts_rank(unoa.searchable(opening.title, opening.discipline, opening.level), asked.terms),
               opening.created_at
        FROM asked
        CROSS JOIN unoa.job_opening AS opening
        JOIN may ON may.code = 'job' AND may.scope_id = opening.scope_id
        WHERE unoa.searchable(opening.title, opening.discipline, opening.level) @@ asked.terms
    )
    SELECT found.kind, found.entity_id, found.scope_id, scope.label, found.title, found.subtitle,
           found.href, found.rank, found.happened_at
    FROM found
    JOIN unoa.scope ON scope.id = found.scope_id
    ORDER BY found.rank DESC, found.happened_at DESC NULLS LAST, found.title
    LIMIT (SELECT ceiling FROM asked);
$$;

REVOKE EXECUTE ON FUNCTION unoa.search_all(uuid, text, text[], integer) FROM PUBLIC;

-- Combien de résultats par nature, pour les filtres de l'écran : même règle,
-- même phrase, sans plafond de nature.
CREATE FUNCTION unoa.search_counts(reader uuid, phrase text)
RETURNS TABLE (kind text, total integer)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, unoa, pg_temp
AS $$
    SELECT found.kind, count(*)::int
    FROM unoa.search_all(reader, phrase, NULL, 100) AS found
    GROUP BY found.kind;
$$;

REVOKE EXECUTE ON FUNCTION unoa.search_counts(uuid, text) FROM PUBLIC;
