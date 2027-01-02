BEGIN;

ALTER TABLE "Composition" ADD COLUMN "deletedAt" TIMESTAMPTZ(3);

CREATE FUNCTION "check_cta_composition_available"() RETURNS TRIGGER AS $$
DECLARE
    deleted_at TIMESTAMPTZ;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW."compositionId" IS NOT DISTINCT FROM OLD."compositionId"
            AND NEW."scheduledAt" IS NOT DISTINCT FROM OLD."scheduledAt" THEN
            RETURN NEW;
        END IF;
    END IF;

    EXECUTE format('SELECT "deletedAt" FROM %I."Composition" WHERE "id" = $1 FOR UPDATE', TG_TABLE_SCHEMA)
        INTO deleted_at USING NEW."compositionId";

    IF deleted_at IS NOT NULL THEN
        RAISE EXCEPTION 'CTA composition is unavailable'
            USING ERRCODE = '23514', CONSTRAINT = 'Cta_composition_available';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Cta_composition_available"
BEFORE INSERT OR UPDATE OF "compositionId", "scheduledAt"
ON "Cta" FOR EACH ROW
EXECUTE FUNCTION "check_cta_composition_available"();

COMMIT;
