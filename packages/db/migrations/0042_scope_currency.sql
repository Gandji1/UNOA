-- Regional inheritance of the currency: a scope that sets no currency of its own
-- reads the one of its nearest ancestor that does, so that no screen has to fall
-- back on a currency written into the code.
CREATE FUNCTION unoa.scope_currency(target uuid) RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, unoa, pg_temp
AS $$
    WITH RECURSIVE up AS (SELECT id, parent_id, currency, 0 AS depth FROM unoa.scope WHERE id = target
        UNION ALL SELECT scope.id, scope.parent_id, scope.currency, up.depth + 1 FROM unoa.scope JOIN up ON scope.id = up.parent_id)
    SELECT currency FROM up WHERE currency IS NOT NULL ORDER BY depth LIMIT 1;
$$;
