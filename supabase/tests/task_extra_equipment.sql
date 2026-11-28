-- Несколько приборов в одной задаче (миграция 0077).
-- Запуск на базе со всеми миграциями:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/task_extra_equipment.sql
-- Всё выполняется в транзакции и откатывается. Ошибка = проверка не прошла.

BEGIN;

CREATE FUNCTION pg_temp.act_as(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  PERFORM set_config('request.jwt.claim.sub', p_user::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
END $$;

CREATE FUNCTION pg_temp.act_as_nobody() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE 'RESET ROLE';
  PERFORM set_config('request.jwt.claims', '', true);
  PERFORM set_config('request.jwt.claim.sub', '', true);
END $$;

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT coalesce(p_ok, false) THEN
    RAISE EXCEPTION 'ПРОВАЛ: %', p_label;
  END IF;
  RAISE NOTICE 'ok: %', p_label;
END $$;

-- Ожидаем отказ с конкретным текстом: интерфейс показывает его пользователю дословно.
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
GRANT SELECT, INSERT, UPDATE, DELETE ON ids TO authenticated;

CREATE FUNCTION pg_temp.uid(p_key text) RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT id FROM ids WHERE k = p_key
$$;

GRANT EXECUTE ON FUNCTION pg_temp.act_as(uuid), pg_temp.act_as_nobody(), pg_temp.check(boolean, text),
  pg_temp.expect_message(text, text, text), pg_temp.uid(text) TO authenticated;

-- ---------------------------------------------------------------- Данные
DO $$
DECLARE
  r text; uid uuid;
  org uuid; site uuid; payer uuid; man uuid; model uuid; eq1 uuid; eq2 uuid; eq3 uuid; task uuid;
BEGIN
  FOREACH r IN ARRAY ARRAY['coordinator', 'engineer'] LOOP
    uid := gen_random_uuid();
    INSERT INTO auth.users (id, email, aud, role) VALUES (uid, 'devices-' || r || '@test.local', 'authenticated', 'authenticated');
    INSERT INTO public.users (id, full_name, role, email, is_active, access_role_key)
    VALUES (uid, 'Приборы ' || r, r::user_role, 'devices-' || r || '@test.local', true, r);
    INSERT INTO ids VALUES (r, uid);
  END LOOP;

  INSERT INTO organizations (name) VALUES ('Приборы: организация') RETURNING id INTO org;
  INSERT INTO sites (name, organization_id) VALUES ('Приборы: площадка', org) RETURNING id INTO site;
  INSERT INTO payers (name, requisites) VALUES ('Приборы: плательщик', '{"inn": "7701234560", "kpp": "770101001"}'::jsonb)
  RETURNING id INTO payer;
  INSERT INTO manufacturers (name) VALUES ('Приборы: производитель') RETURNING id INTO man;
  INSERT INTO equipment_models (manufacturer_id, name) VALUES (man, 'Приборы: модель') RETURNING id INTO model;
  INSERT INTO equipment (serial_number, manufacturer_id, model_id, current_site_id, current_payer_id)
  VALUES ('DEV-1', man, model, site, payer) RETURNING id INTO eq1;
  INSERT INTO equipment (serial_number, manufacturer_id, model_id, current_site_id, current_payer_id)
  VALUES ('DEV-2', man, model, site, payer) RETURNING id INTO eq2;
  INSERT INTO equipment (serial_number, manufacturer_id, model_id, current_site_id, current_payer_id)
  VALUES ('DEV-3', man, model, site, payer) RETURNING id INTO eq3;

  -- Повторы, пустое значение и основной прибор в списке — форма может прислать и так.
  INSERT INTO tasks (title, work_type_code, equipment_id, extra_equipment_ids, site_id, payer_id, created_by,
                     deadline_from, deadline_to, engineer_id)
  VALUES ('ТО трёх приборов', 'repair', eq1, ARRAY[eq2, NULL, eq1, eq3, eq2], site, payer,
          (SELECT id FROM ids WHERE k = 'coordinator'), current_date, current_date + 3,
          (SELECT id FROM ids WHERE k = 'engineer'))
  RETURNING id INTO task;

  INSERT INTO ids VALUES ('eq1', eq1), ('eq2', eq2), ('eq3', eq3), ('task', task);
END $$;

-- ---------------------------------------------------------------- Список чистится сам
SELECT pg_temp.check((SELECT extra_equipment_ids = ARRAY[pg_temp.uid('eq2'), pg_temp.uid('eq3')] FROM tasks WHERE id = pg_temp.uid('task')),
  'повторы, пустое значение и основной прибор из списка убраны, порядок — как выбирали');

SELECT pg_temp.expect_message(
  format('UPDATE tasks SET extra_equipment_ids = ARRAY[%L::uuid] WHERE id = %L', gen_random_uuid(), pg_temp.uid('task')),
  'Одного из приборов нет в базе: выберите приборы из списка заново',
  'несуществующий прибор не принимается');

SELECT pg_temp.expect_message(
  format('UPDATE tasks SET extra_equipment_ids = (SELECT array_agg(gen_random_uuid()) FROM generate_series(1, 51)) WHERE id = %L', pg_temp.uid('task')),
  'В задаче не больше 50 дополнительных приборов: для большего числа создайте ещё одну задачу',
  'больше 50 приборов не принимается');

-- Основным стал прибор из списка: в дополнительных он не остаётся.
UPDATE tasks SET equipment_id = pg_temp.uid('eq2') WHERE id = pg_temp.uid('task');
SELECT pg_temp.check((SELECT extra_equipment_ids = ARRAY[pg_temp.uid('eq3')] FROM tasks WHERE id = pg_temp.uid('task')),
  'основной прибор не дублируется в дополнительных');
UPDATE tasks SET equipment_id = pg_temp.uid('eq1'), extra_equipment_ids = ARRAY[pg_temp.uid('eq2'), pg_temp.uid('eq3')]
 WHERE id = pg_temp.uid('task');

-- ---------------------------------------------------------------- Кто меняет
SELECT pg_temp.act_as(pg_temp.uid('engineer'));
SELECT pg_temp.expect_message(
  format('UPDATE tasks SET extra_equipment_ids = ARRAY[%L::uuid] WHERE id = %L', pg_temp.uid('eq2'), pg_temp.uid('task')),
  'Недостаточно прав: приборы задачи меняет координатор',
  'инженер приборы задачи не меняет');
SELECT pg_temp.check((SELECT extra_equipment_ids = ARRAY[pg_temp.uid('eq2'), pg_temp.uid('eq3')] FROM tasks WHERE id = pg_temp.uid('task')),
  'инженер видит все приборы своей задачи');

SELECT pg_temp.act_as(pg_temp.uid('coordinator'));
UPDATE tasks SET extra_equipment_ids = ARRAY[pg_temp.uid('eq3')] WHERE id = pg_temp.uid('task');
SELECT pg_temp.check((SELECT extra_equipment_ids = ARRAY[pg_temp.uid('eq3')] FROM tasks WHERE id = pg_temp.uid('task')),
  'координатор приборы задачи меняет');
UPDATE tasks SET extra_equipment_ids = ARRAY[pg_temp.uid('eq2'), pg_temp.uid('eq3')] WHERE id = pg_temp.uid('task');

-- ---------------------------------------------------------------- Задачи прибора
-- Так ищет интерфейс: основной прибор или прибор в списке (or=(equipment_id.eq.X,extra_equipment_ids.cs.{X})).
SELECT pg_temp.check((SELECT count(*) = 1 FROM tasks
   WHERE equipment_id = pg_temp.uid('eq3') OR extra_equipment_ids @> ARRAY[pg_temp.uid('eq3')]),
  'задача находится и по дополнительному прибору');

-- ---------------------------------------------------------------- Отчёт: задача у каждого прибора
SELECT pg_temp.check((SELECT count(*) = 3 FROM public.report_task_breakdown(current_date - 1, current_date + 1)
   WHERE section = 'equipment' AND item_code IN (pg_temp.uid('eq1')::text, pg_temp.uid('eq2')::text, pg_temp.uid('eq3')::text)
     AND task_count = 1),
  'в разрезе «Приборы» задача считается у каждого из трёх приборов');
SELECT pg_temp.check((SELECT count(*) = 1 FROM public.report_task_breakdown(current_date - 1, current_date + 1)
   WHERE section = 'equipment' AND item_name LIKE '%DEV-2'),
  'у дополнительного прибора в отчёте его название и S/N');
SELECT pg_temp.act_as_nobody();

-- ---------------------------------------------------------------- Удалённый прибор уходит из списка
DELETE FROM equipment WHERE id = pg_temp.uid('eq3');
SELECT pg_temp.check((SELECT extra_equipment_ids = ARRAY[pg_temp.uid('eq2')] FROM tasks WHERE id = pg_temp.uid('task')),
  'удалённый прибор убран из списка задачи');

ROLLBACK;
