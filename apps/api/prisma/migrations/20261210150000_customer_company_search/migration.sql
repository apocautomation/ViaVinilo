-- D-181: la empresa (marca o razón social) del cliente, en minúsculas y sin tildes, para el buscador.
-- La mantiene la base con un trigger: la empresa se guarda desde muchos lados (ERP, app, mails, importación).
ALTER TABLE "Customer" ADD COLUMN "companySearchText" TEXT NOT NULL DEFAULT '';

CREATE FUNCTION customer_company_search_text() RETURNS trigger AS $$
BEGIN
  NEW."companySearchText" := btrim(regexp_replace(lower(translate(
    coalesce(NEW."businessName", '') || ' ' || coalesce(NEW."legalName", ''),
    'ÁÀÄÂÉÈËÊÍÌÏÎÓÒÖÔÚÙÜÛÑÇáàäâéèëêíìïîóòöôúùüûñç',
    'AAAAEEEEIIIIOOOOUUUUNCaaaaeeeeiiiioooouuuunc'
  )), '\s+', ' ', 'g'));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER customer_company_search_text
  BEFORE INSERT OR UPDATE OF "businessName", "legalName" ON "Customer"
  FOR EACH ROW EXECUTE FUNCTION customer_company_search_text();

-- Los clientes que ya existen: el UPDATE dispara el trigger.
UPDATE "Customer" SET "businessName" = "businessName" WHERE "businessName" IS NOT NULL OR "legalName" IS NOT NULL;
