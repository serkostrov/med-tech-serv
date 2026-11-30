-- Уведомления в MAX (миграция 0082).
-- Запуск на базе со всеми миграциями:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/max_notifications.sql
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
  IF NOT coalesce(p_ok, false) THEN RAISE EXCEPTION 'ПРОВАЛ: %', p_label; END IF;
  RAISE NOTICE 'ok: %', p_label;
END $$;
CREATE FUNCTION pg_temp.refused(p_sql text, p_state text, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE <> p_state THEN RAISE EXCEPTION 'ПРОВАЛ: % — код %, текст «%»', p_label, SQLSTATE, SQLERRM; END IF;
    RAISE NOTICE 'ok: % («%»)', p_label, SQLERRM;
    RETURN;
  END;
  RAISE EXCEPTION 'ПРОВАЛ: % — команда прошла, а должна быть отклонена', p_label;
END $$;
CREATE TEMP TABLE ids (k text PRIMARY KEY, id uuid);
GRANT SELECT ON ids TO authenticated;
CREATE FUNCTION pg_temp.uid(p_key text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM ids WHERE k = p_key $$;
GRANT EXECUTE ON FUNCTION pg_temp.act_as(uuid), pg_temp.act_as_nobody(), pg_temp.check(boolean, text), pg_temp.refused(text, text, text), pg_temp.uid(text) TO authenticated;

DO $$
DECLARE
  r text; uid uuid; org uuid; site uuid; payer uuid; man uuid; md uuid; eq uuid; task uuid;
BEGIN
  -- У координатора есть право писать в строки сотрудников ниже проверяется стражем, а не политикой.
  FOREACH r IN ARRAY ARRAY['coordinator', 'engineer', 'admin', 'supervisor'] LOOP
    uid := gen_random_uuid();
    INSERT INTO auth.users (id, email, aud, role) VALUES (uid, 'max-' || r || '@test.local', 'authenticated', 'authenticated');
    INSERT INTO public.users (id, full_name, role, email, telegram_chat_id, is_active, access_role_key)
    VALUES (uid, 'MAX ' || r, r::user_role, 'max-' || r || '@test.local', CASE WHEN r = 'engineer' THEN '9100001' END, true, r);
    INSERT INTO ids VALUES (r, uid);
  END LOOP;
  INSERT INTO organizations (name) VALUES ('MAX: организация') RETURNING id INTO org;
  INSERT INTO sites (name, organization_id) VALUES ('MAX: площадка', org) RETURNING id INTO site;
  INSERT INTO payers (name) VALUES ('MAX: плательщик') RETURNING id INTO payer;
  INSERT INTO manufacturers (name) VALUES ('MAX: производитель') RETURNING id INTO man;
  INSERT INTO equipment_models (manufacturer_id, name) VALUES (man, 'MAX: модель') RETURNING id INTO md;
  INSERT INTO equipment (serial_number, manufacturer_id, model_id, current_site_id, current_payer_id)
  VALUES ('MAX-1', man, md, site, payer) RETURNING id INTO eq;
  INSERT INTO tasks (title, work_type_code, equipment_id, site_id, payer_id, created_by, call_date, deadline_from, deadline_to, status_code)
  VALUES ('MAX: ремонт', 'repair', eq, site, payer, (SELECT id FROM ids WHERE k = 'coordinator'), current_date, current_date, current_date + 3, 'new')
  RETURNING id INTO task;
  INSERT INTO ids VALUES ('task', task);
END $$;

-- ---------------------------------------------------------------- Номер в профиле
SELECT pg_temp.act_as(pg_temp.uid('engineer'));
SELECT pg_temp.check((SELECT public.set_my_max_user_id(' 77000111 ')) = '77000111', 'сотрудник сохраняет свой номер MAX');
SELECT pg_temp.refused('SELECT public.set_my_max_user_id(''-5'')', '22023', 'номер только из цифр');
UPDATE public.users SET max_user_id = '555' WHERE id = pg_temp.uid('engineer');
SELECT pg_temp.act_as_nobody();
SELECT pg_temp.check((SELECT max_user_id = '77000111' AND telegram_chat_id = '9100001' FROM public.users WHERE id = pg_temp.uid('engineer')),
  'в обход функции номер не меняется, номер Telegram остался прежним');

SELECT pg_temp.act_as(pg_temp.uid('admin'));
UPDATE public.users SET max_user_id = '77000222' WHERE id = pg_temp.uid('supervisor');
SELECT pg_temp.refused(format('UPDATE public.users SET max_user_id = %L WHERE id = %L', 'abc', pg_temp.uid('supervisor')), '23514', 'администратор тоже вписывает только цифры');
SELECT pg_temp.act_as_nobody();
SELECT pg_temp.check((SELECT max_user_id = '77000222' FROM public.users WHERE id = pg_temp.uid('supervisor')), 'администратор вписывает номер сотруднику');

-- ---------------------------------------------------------------- Рассылка
UPDATE public.tasks SET engineer_id = pg_temp.uid('engineer'), status_code = 'assigned' WHERE id = pg_temp.uid('task');
INSERT INTO ids SELECT 'event', id FROM integration_outbox
 WHERE event_type = 'task_engineer_assigned' AND aggregate_id = pg_temp.uid('task') ORDER BY occurred_at DESC LIMIT 1;
SELECT pg_temp.check((SELECT string_agg(recipient_address, ',') FROM public.load_max_event_plan(pg_temp.uid('event')) WHERE recipient_user_id = pg_temp.uid('engineer')) = '77000111',
  'назначение приходит инженеру на номер MAX');
SELECT pg_temp.check((SELECT string_agg(recipient_address, ',') FROM public.load_telegram_event_plan(pg_temp.uid('event')) WHERE recipient_user_id = pg_temp.uid('engineer')) = '9100001',
  'план Telegram по-прежнему берёт номер Telegram');
SELECT pg_temp.check((SELECT variables ->> 'taskTitle' = 'MAX: ремонт' AND body_template <> '' FROM public.load_max_event_plan(pg_temp.uid('event')) WHERE recipient_user_id = pg_temp.uid('engineer')),
  'шаблон и данные задачи те же, что в почте');

INSERT INTO public.notification_preferences (user_id, event_code, channel, is_enabled)
VALUES (pg_temp.uid('engineer'), 'task_engineer_assigned', 'max', false);
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.load_max_event_plan(pg_temp.uid('event')) WHERE recipient_user_id = pg_temp.uid('engineer'))
    AND EXISTS (SELECT 1 FROM public.load_telegram_event_plan(pg_temp.uid('event')) WHERE recipient_user_id = pg_temp.uid('engineer')),
  'выключенный MAX не влияет на другие каналы');

SELECT pg_temp.check(has_function_privilege('medtech_worker', 'public.load_max_event_plan(uuid)', 'execute')
    AND has_function_privilege('medtech_worker', 'public.load_telegram_event_plan(uuid)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.load_max_event_plan(uuid)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.load_telegram_event_plan(uuid)', 'execute')
    AND NOT has_function_privilege('anon', 'public.load_max_event_plan(uuid)', 'execute'),
  'план рассылки читает только служба');
SELECT pg_temp.check(NOT has_function_privilege('medtech_worker', 'public.load_messenger_event_plan(uuid, public.notification_channel)', 'execute')
    AND NOT has_function_privilege('authenticated', 'public.load_messenger_event_plan(uuid, public.notification_channel)', 'execute'),
  'общую функцию напрямую не вызвать');
SELECT pg_temp.check(has_function_privilege('authenticated', 'public.set_my_max_user_id(text)', 'execute')
    AND NOT has_function_privilege('anon', 'public.set_my_max_user_id(text)', 'execute'),
  'номер MAX сохраняет только вошедший сотрудник');

-- Служба зовёт план под своей ролью.
SET LOCAL ROLE medtech_worker;
SELECT count(*) FROM public.load_max_event_plan((SELECT '00000000-0000-4000-8000-000000000000'::uuid));
RESET ROLE;
SELECT pg_temp.check(true, 'под ролью службы план открывается');

ROLLBACK;
