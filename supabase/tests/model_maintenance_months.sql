-- Период ТО у модели прибора (миграция 0080).
-- Запуск на базе со всеми миграциями:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/model_maintenance_months.sql
-- Всё выполняется в транзакции и откатывается. Ошибка = проверка не прошла.

BEGIN;

CREATE FUNCTION pg_temp.act_as(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
END $$;
CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT coalesce(p_ok, false) THEN RAISE EXCEPTION 'ПРОВАЛ: %', p_label; END IF;
  RAISE NOTICE 'ok: %', p_label;
END $$;
CREATE FUNCTION pg_temp.refused(p_sql text, p_constraint text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE got text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN check_violation THEN
    GET STACKED DIAGNOSTICS got = CONSTRAINT_NAME;
    IF got <> p_constraint THEN RAISE EXCEPTION 'ПРОВАЛ: % — сработало %', p_label, got; END IF;
    RAISE NOTICE 'ok: %', p_label;
    RETURN;
  END;
  RAISE EXCEPTION 'ПРОВАЛ: % — команда прошла, а должна быть отклонена', p_label;
END $$;
CREATE TEMP TABLE ids (k text PRIMARY KEY, id uuid);
GRANT SELECT, INSERT ON ids TO authenticated;
GRANT EXECUTE ON FUNCTION pg_temp.act_as(uuid), pg_temp.check(boolean, text), pg_temp.refused(text, text, text) TO authenticated;

DO $$
DECLARE coord uuid := gen_random_uuid(); eng uuid := gen_random_uuid(); m uuid; md uuid; org uuid; site uuid; payer uuid; eq uuid;
BEGIN
  INSERT INTO auth.users (id, email, aud, role) VALUES
    (coord, 'months-coord@test.local', 'authenticated', 'authenticated'), (eng, 'months-eng@test.local', 'authenticated', 'authenticated');
  INSERT INTO public.users (id, full_name, role, email, is_active, access_role_key) VALUES
    (coord, 'Период ТО: координатор', 'coordinator', 'months-coord@test.local', true, 'coordinator'),
    (eng, 'Период ТО: инженер', 'engineer', 'months-eng@test.local', true, 'engineer');
  INSERT INTO organizations (name) VALUES ('Период ТО: организация') RETURNING id INTO org;
  INSERT INTO sites (name, organization_id) VALUES ('Период ТО: площадка', org) RETURNING id INTO site;
  INSERT INTO payers (name) VALUES ('Период ТО: плательщик') RETURNING id INTO payer;
  INSERT INTO manufacturers (name) VALUES ('Период ТО: производитель') RETURNING id INTO m;
  INSERT INTO equipment_models (manufacturer_id, name) VALUES (m, 'Период ТО: модель') RETURNING id INTO md;
  INSERT INTO equipment (serial_number, manufacturer_id, model_id, current_site_id, current_payer_id)
  VALUES ('MONTHS-1', m, md, site, payer) RETURNING id INTO eq;
  INSERT INTO ids VALUES ('coord', coord), ('eng', eng), ('model', md), ('eq', eq);
END $$;

SELECT pg_temp.check((SELECT maintenance_months IS NULL FROM equipment_models WHERE id = (SELECT id FROM ids WHERE k = 'model')), 'у новой модели период не указан');
UPDATE equipment_models SET maintenance_months = 6 WHERE id = (SELECT id FROM ids WHERE k = 'model');
SELECT pg_temp.check((SELECT maintenance_months = 6 FROM equipment_models WHERE id = (SELECT id FROM ids WHERE k = 'model')), 'период сохраняется');
SELECT pg_temp.refused(format('UPDATE equipment_models SET maintenance_months = 0 WHERE id = %L', (SELECT id FROM ids WHERE k = 'model')),
  'equipment_models_maintenance_months_valid', 'ноль месяцев не принимается');
SELECT pg_temp.refused(format('UPDATE equipment_models SET maintenance_months = 61 WHERE id = %L', (SELECT id FROM ids WHERE k = 'model')),
  'equipment_models_maintenance_months_valid', 'больше 60 месяцев не принимается');

-- Инженер период видит, но не меняет: справочники ведёт не он.
SELECT pg_temp.act_as((SELECT id FROM ids WHERE k = 'eng'));
UPDATE equipment_models SET maintenance_months = 1 WHERE id = (SELECT id FROM ids WHERE k = 'model');
SELECT pg_temp.check((SELECT maintenance_months = 6 FROM equipment_models WHERE id = (SELECT id FROM ids WHERE k = 'model')), 'инженер период не меняет');
RESET ROLE;

-- То же, что делает окно: план на год с прежним периодом и новыми ТО, прежний остаётся той же строкой.
SELECT pg_temp.act_as((SELECT id FROM ids WHERE k = 'coord'));
SELECT public.replace_maintenance_plan((SELECT id FROM ids WHERE k = 'eq'), 2027, '[{"periodFrom": "2027-02-01", "periodTo": "2027-02-10"}]');
INSERT INTO ids SELECT 'kept', id FROM maintenance_plans WHERE equipment_id = (SELECT id FROM ids WHERE k = 'eq');
SELECT public.replace_maintenance_plan((SELECT id FROM ids WHERE k = 'eq'), 2027,
  '[{"periodFrom": "2027-02-01", "periodTo": "2027-02-10"}, {"periodFrom": "2027-05-30", "periodTo": "2027-06-13"}, {"periodFrom": "2027-12-25", "periodTo": "2028-01-08"}]');
SELECT pg_temp.check((SELECT count(*) = 3 FROM maintenance_plans WHERE equipment_id = (SELECT id FROM ids WHERE k = 'eq'))
    AND EXISTS (SELECT 1 FROM maintenance_plans WHERE id = (SELECT id FROM ids WHERE k = 'kept')),
  'новые ТО добавлены (в том числе через Новый год), прежний период остался той же строкой');
RESET ROLE;

ROLLBACK;
