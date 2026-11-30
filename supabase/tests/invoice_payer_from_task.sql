-- Плательщик счёта из задачи (миграция 0078).
-- Запуск на базе со всеми миграциями:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/invoice_payer_from_task.sql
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

CREATE FUNCTION pg_temp.expect_message(p_sql text, p_message text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE got text;
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    got := SQLERRM;
    IF got <> p_message THEN
      RAISE EXCEPTION 'ПРОВАЛ: % — сообщение «%», ожидалось «%»', p_label, got, p_message;
    END IF;
    RAISE NOTICE 'ok: % («%»)', p_label, got;
    RETURN;
  END;
  RAISE EXCEPTION 'ПРОВАЛ: % — команда прошла, а должна быть отклонена', p_label;
END $$;

CREATE TEMP TABLE ids (k text PRIMARY KEY, id uuid);
GRANT SELECT, INSERT ON ids TO authenticated;
CREATE FUNCTION pg_temp.uid(p_key text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM ids WHERE k = p_key $$;
GRANT EXECUTE ON FUNCTION pg_temp.act_as(uuid), pg_temp.check(boolean, text), pg_temp.expect_message(text, text, text), pg_temp.uid(text) TO authenticated;

DO $$
DECLARE
  coord uuid := gen_random_uuid();
  org uuid; home uuid; other uuid; p1 uuid; p2 uuid; m uuid; md uuid; eq1 uuid; eq2 uuid;
  same_task uuid; other_task uuid; moved_task uuid; second_task uuid; wt text;
BEGIN
  INSERT INTO auth.users (id, email, aud, role) VALUES (coord, 'payer-coord@test.local', 'authenticated', 'authenticated');
  INSERT INTO public.users (id, full_name, role, email, is_active, access_role_key)
  VALUES (coord, 'Плательщики: координатор', 'coordinator', 'payer-coord@test.local', true, 'coordinator');
  INSERT INTO organizations (name) VALUES ('Плательщики: организация') RETURNING id INTO org;
  INSERT INTO sites (name, organization_id) VALUES ('Плательщики: своя площадка', org) RETURNING id INTO home;
  INSERT INTO sites (name, organization_id) VALUES ('Плательщики: другая площадка', org) RETURNING id INTO other;
  INSERT INTO payers (name) VALUES ('Плательщики: первый') RETURNING id INTO p1;
  INSERT INTO payers (name) VALUES ('Плательщики: второй') RETURNING id INTO p2;
  INSERT INTO manufacturers (name) VALUES ('Плательщики: производитель') RETURNING id INTO m;
  INSERT INTO equipment_models (manufacturer_id, name) VALUES (m, 'Плательщики: модель') RETURNING id INTO md;
  INSERT INTO equipment (serial_number, manufacturer_id, model_id, current_site_id, current_payer_id)
  VALUES ('PAY-1', m, md, home, p1) RETURNING id INTO eq1;
  INSERT INTO equipment (serial_number, manufacturer_id, model_id, current_site_id, current_payer_id)
  VALUES ('PAY-2', m, md, other, p2) RETURNING id INTO eq2;
  SELECT code INTO wt FROM work_types WHERE is_active AND NOT coalesce(requires_hours, false) ORDER BY code LIMIT 1;

  INSERT INTO tasks (title, work_type_code, equipment_id, site_id, payer_id, created_by, deadline_from, deadline_to)
  VALUES ('На своей площадке', wt, eq1, home, p1, coord, current_date, current_date + 3) RETURNING id INTO same_task;
  INSERT INTO tasks (title, work_type_code, equipment_id, site_id, payer_id, created_by, deadline_from, deadline_to)
  VALUES ('До переезда прибора', wt, eq1, home, p1, coord, current_date, current_date + 3) RETURNING id INTO moved_task;
  INSERT INTO tasks (title, work_type_code, equipment_id, site_id, payer_id, created_by, deadline_from, deadline_to)
  VALUES ('Второй прибор', wt, eq2, other, p2, coord, current_date, current_date + 3) RETURNING id INTO second_task;
  INSERT INTO ids VALUES ('coord', coord), ('home', home), ('other', other), ('p1', p1), ('p2', p2), ('eq1', eq1), ('eq2', eq2),
    ('same', same_task), ('moved', moved_task), ('second', second_task);
END $$;

-- ---------------------------------------------------------------- Другой клиент — только в задаче
SELECT pg_temp.act_as(pg_temp.uid('coord'));
SELECT pg_temp.expect_message(
  format('INSERT INTO tasks (title, work_type_code, equipment_id, site_id, payer_id, created_by, deadline_from, deadline_to)
          SELECT %L, work_type_code, %L, %L, %L, %L, current_date, current_date + 3 FROM tasks WHERE id = %L',
         'Без причины', pg_temp.uid('eq1'), pg_temp.uid('other'), pg_temp.uid('p2'), pg_temp.uid('coord'), pg_temp.uid('same')),
  'Для замены плательщика задачи обязательны автор и причина',
  'другой плательщик в задаче без причины не принимается');

WITH created AS (
  INSERT INTO tasks (title, work_type_code, equipment_id, site_id, payer_id, created_by, deadline_from, deadline_to,
                     payer_override_reason, payer_overridden_by)
  SELECT 'На другой площадке', work_type_code, pg_temp.uid('eq1'), pg_temp.uid('other'), pg_temp.uid('p2'), pg_temp.uid('coord'),
         current_date, current_date + 3, 'Клиент задачи: Плательщики: другая площадка', pg_temp.uid('coord')
    FROM tasks WHERE id = pg_temp.uid('same')
  RETURNING id
)
INSERT INTO ids SELECT 'elsewhere', id FROM created;
SELECT pg_temp.check((SELECT site_id = pg_temp.uid('other') AND payer_id = pg_temp.uid('p2') FROM tasks WHERE id = pg_temp.uid('elsewhere')),
  'задача создана на другой площадке и с её плательщиком');
SELECT pg_temp.check((SELECT current_site_id = pg_temp.uid('home') AND current_payer_id = pg_temp.uid('p1') FROM equipment WHERE id = pg_temp.uid('eq1')),
  'прибор остался на своей площадке со своим плательщиком');
RESET ROLE;

SET session_replication_role = replica;
UPDATE tasks SET status_code = 'closed', engineer_id = pg_temp.uid('coord'), call_reason = 'Поломка', work_description = 'Сделано'
 WHERE id IN (SELECT id FROM ids WHERE k IN ('same', 'moved', 'second', 'elsewhere'));
SET session_replication_role = origin;

-- ---------------------------------------------------------------- Счёт — по плательщику задачи
SELECT pg_temp.act_as(pg_temp.uid('coord'));
SELECT pg_temp.expect_message(
  format('SELECT public.create_invoice(%L, ARRAY[%L]::uuid[], NULL)', pg_temp.uid('p1'), pg_temp.uid('elsewhere')),
  'Для замены плательщика счёта обязательны автор и причина',
  'плательщик прибора вместо плательщика задачи — уже замена, нужна причина');
SELECT pg_temp.expect_message(
  format('SELECT public.create_invoice(%L, ARRAY[%L, %L]::uuid[], NULL)', pg_temp.uid('p1'), pg_temp.uid('same'), pg_temp.uid('elsewhere')),
  'У задач счёта должен быть один плательщик: для другого плательщика создайте отдельный счёт',
  'один прибор, но плательщики задач разные: общий счёт не создаётся');
SELECT pg_temp.check((SELECT count(*) = 0 FROM invoices WHERE payer_id IN (pg_temp.uid('p1'), pg_temp.uid('p2'))),
  'после отказов пустых черновиков не осталось');

INSERT INTO ids SELECT 'inv', public.create_invoice(pg_temp.uid('p2'), ARRAY[pg_temp.uid('elsewhere'), pg_temp.uid('second')], NULL);
SELECT pg_temp.check((SELECT payer_id = pg_temp.uid('p2') AND inherited_payer_id = pg_temp.uid('p2') AND payer_snapshot_source = 'task'
    AND payer_override_reason IS NULL AND source_task_id IS NOT NULL AND source_equipment_id IS NOT NULL
   FROM invoices WHERE id = pg_temp.uid('inv')),
  'счёт на плательщика задачи без причины; приборы могут быть с разными плательщиками');

-- ---------------------------------------------------------------- Прибор переехал после закрытия задачи
RESET ROLE;
UPDATE equipment SET current_site_id = pg_temp.uid('other'), current_payer_id = pg_temp.uid('p2') WHERE id = pg_temp.uid('eq1');
SELECT pg_temp.act_as(pg_temp.uid('coord'));
INSERT INTO ids SELECT 'inv_moved', public.create_invoice(pg_temp.uid('p1'), ARRAY[pg_temp.uid('moved'), pg_temp.uid('same')], NULL);
SELECT pg_temp.check((SELECT payer_id = pg_temp.uid('p1') AND payer_snapshot_source = 'task' FROM invoices WHERE id = pg_temp.uid('inv_moved')),
  'прибор переехал, а счёт за старую задачу — на её плательщика');
RESET ROLE;

-- ---------------------------------------------------------------- Счета до 0078
INSERT INTO invoices (payer_id, status, source_equipment_id) VALUES (pg_temp.uid('p2'), 'draft', pg_temp.uid('eq1'));
SELECT pg_temp.check((SELECT payer_snapshot_source = 'equipment' FROM invoices WHERE source_equipment_id = pg_temp.uid('eq1') AND source_task_id IS NULL),
  'счёт без задачи-источника берёт плательщика из прибора, как раньше');

ROLLBACK;
