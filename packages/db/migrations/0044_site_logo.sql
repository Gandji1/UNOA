-- Logo de l'établissement (module CMS).
--
-- Chaque site porte déjà son nom, son slogan et son image d'accueil ; il lui
-- manquait sa marque. Sans ce champ, l'icône du navigateur et l'image qui
-- s'affiche à la place d'un lien partagé seraient celles de la plateforme pour
-- tous les établissements — un établissement verrait la marque d'un autre sur
-- ses propres liens.
--
-- Le logo suit le texte du site : il est versionné, archivé à la publication et
-- traduisible, car une marque peut différer selon la langue.

ALTER TABLE unoa.site_text
    ADD COLUMN logo_url text CHECK (logo_url IS NULL OR (logo_url ~ '^https://[^\s]+$' AND length(logo_url) <= 2000));

-- Le contrôle d'immuabilité compare l'intégralité d'une version : sans cette
-- colonne, un logo pourrait être changé dans une version déjà publiée, sans
-- archivage ni trace.
CREATE OR REPLACE FUNCTION unoa.validate_site_text() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, unoa, pg_temp
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.state <> 'draft' THEN
            RAISE EXCEPTION 'A text version starts as a draft' USING ERRCODE = '23514';
        END IF;
        RETURN NEW;
    END IF;
    IF ROW(NEW.id, NEW.site_id, NEW.language, NEW.name, NEW.short_name, NEW.tagline, NEW.hero_title, NEW.hero_text,
           NEW.hero_image_url, NEW.logo_url, NEW.about, NEW.contact, NEW.legal_notice, NEW.privacy_notice, NEW.footer,
           NEW.author_id, NEW.created_at)
        IS DISTINCT FROM ROW(OLD.id, OLD.site_id, OLD.language, OLD.name, OLD.short_name, OLD.tagline, OLD.hero_title, OLD.hero_text,
           OLD.hero_image_url, OLD.logo_url, OLD.about, OLD.contact, OLD.legal_notice, OLD.privacy_notice, OLD.footer,
           OLD.author_id, OLD.created_at) THEN
        RAISE EXCEPTION 'A text version is immutable; save a new version' USING ERRCODE = '23514';
    END IF;
    IF NEW.state IS DISTINCT FROM OLD.state AND NOT (
        (OLD.state = 'draft' AND NEW.state IN ('published', 'archived')) OR (OLD.state = 'published' AND NEW.state = 'archived')
    ) THEN
        RAISE EXCEPTION 'Text version transition refused' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;

-- La signature change, donc la fonction est remplacée et non modifiée.
DROP FUNCTION unoa.public_site(text, text);
CREATE FUNCTION unoa.public_site(requested_host text, wanted_language text)
RETURNS TABLE (site_id uuid, scope_id uuid, language text, default_language text, languages text[],
               name text, short_name text, tagline text, hero_title text, hero_text text, hero_image_url text,
               logo_url text, about text, contact text, legal_notice text, privacy_notice text, footer text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, unoa, pg_temp
AS $$
    SELECT site.id, site.scope_id, content.language, site.default_language,
           (SELECT array_agg(language ORDER BY language) FROM unoa.site_text WHERE site_id = site.id AND state = 'published'),
           content.name, content.short_name, content.tagline, content.hero_title, content.hero_text, content.hero_image_url,
           content.logo_url, content.about, content.contact, content.legal_notice, content.privacy_notice, content.footer
    FROM unoa.site_host AS host
    JOIN unoa.site ON site.id = host.site_id AND site.online
    JOIN LATERAL (
        SELECT * FROM unoa.site_text AS candidate
        WHERE candidate.site_id = site.id AND candidate.state = 'published'
          AND candidate.language IN (wanted_language, split_part(wanted_language, '-', 1), site.default_language)
        ORDER BY candidate.language = wanted_language DESC, candidate.language = split_part(wanted_language, '-', 1) DESC
        LIMIT 1
    ) AS content ON true
    WHERE host.host = lower(requested_host);
$$;

-- Attention : les droits du rôle web sur `site_text` sont déclarés colonne par
-- colonne, donc une colonne neuve n'en hérite pas. `grant-web.psql` doit être
-- rejoué après cette migration, sinon toute publication de texte de site est
-- refusée — et `verify-web.psql` le contrôle désormais explicitement.
--
-- Le remplacement d'une fonction rend l'exécution publique par défaut : la
-- restriction posée en 0009 est reconduite, et le rôle web la retrouve par
-- `infra/postgres/grant-web.psql`.
REVOKE EXECUTE ON FUNCTION unoa.public_site(text, text) FROM PUBLIC;
