-- Напоминание о плановом ТО заранее (миграция 0081).
-- Запуск на базе со всеми миграциями:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/maintenance_reminder.sql
-- Всё выполняется в транзакции и откатывается. Ошибка = проверка не прошла.

BEGIN;

CREATE FUNCTION pg_temp.check(p_ok boolean, p_label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF NOT coalesce(p_ok, false) THEN RAISE EXCEPTION 'ПРОВАЛ: %', p_label; END IF;
  RAISE NOTICE 'ok: %', p_label;
END $$;
CREATE TEMP TABLE ids (k text PRIMARY KEY, id uuid);
CREATE FUNCTION pg_temp.uid(p_key text) RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT id FROM ids WHERE k = p_key $$;
CREATE FUNCTION pg_temp.reminders(p_key text) RETURNS bigint LANGUAGE sql STABLE AS $$
  SELECT count(*) FROM integration_outbox WHERE event_type = 'task_maintenance_soon' AND aggregate_id = pg_temp.uid(p_key)
$$;

DO $$
DECLARE
  coord uuid := gen_random_uuid(); coord_off uuid := gen_random_uuid(); eng uuid := gen_random_uuid();
  org uuid; site uuid; payer uuid; man uuid; md uuid; eq uuid; plan uuid; task uuid;
BEGIN
  INSERT INTO auth.users (id, email, aud, role) VALUES
    (coord, 'soon-coord@test.local', 'authenticated', 'authenticated'),
    (coord_off, 'soon-off@test.local', 'authenticated', 'authenticated'),
    (eng, 'soon-eng@test.local', 'authenticated', 'authenticated');
  INSERT INTO public.users (id, full_name, role, email, telegram_chat_id, is_active, access_role_key) VALUES
    (coord, 'Скоро ТО: координатор', 'coordinator', 'soon-coord@test.local', '8100001', true, 'coordinator'),
    (coord_off, 'Скоро ТО: отключён', 'coordinator', 'soon-off@test.local', '8100002', false, 'coordinator'),
    (eng, 'Скоро ТО: инженер', 'engineer', 'soon-eng@test.local', '8100003', true, 'engineer');
  INSERT INTO organizations (name) VALUES ('Скоро ТО: организация') RETURNING id INTO org;
  INSERT INTO sites (name, organization_id) VALUES ('Скоро ТО: площадка', org) RETURNING id INTO site;
  INSERT INTO payers (name) VALUES ('Скоро ТО: плательщик') RETURNING id INTO payer;
  INSERT INTO manufacturers (name) VALUES ('Скоро ТО: производитель') RETURNING id INTO man;
  INSERT INTO equipment_models (manufacturer_id, name) VALUES (man, 'Скоро ТО: модель') RETURNING id INTO md;
  INSERT INTO equipment (serial_number, manufacturer_id, model_id, current_site_id, current_payer_id)
  VALUES ('SOON-1', man, md, site, payer) RETURNING id INTO eq;
  INSERT INTO maintenance_plans (equipment_id, plan_year, period_no, period_from, period_to, work_type_code, created_by)
  VALUES (eq, 2027, 1, '2027-03-15', '2027-03-29', 'maintenance', coord) RETURNING id INTO plan;
  INSERT INTO tasks (title, work_type_code, equipment_id, site_id, payer_id, created_by, deadline_from, deadline_to,
                     status_code, is_maintenance_plan, maintenance_plan_id)
  VALUES ('ТО 2027', 'maintenance', eq, site, payer, coord, '2027-03-15', '2027-03-29', 'planned', true, plan) RETURNING id INTO task;
  INSERT INTO ids VALUES ('coord', coord), ('task', task);
  INSERT INTO tasks (title, work_type_code, equipment_id, site_id, payer_id, created_by, deadline_from, deadline_to)
  VALUES ('Обычный ремонт', 'repair', eq, site, payer, coord, '2027-03-15', '2027-03-29') RETURNING id INTO task;
  INSERT INTO ids VALUES ('repair', task);
END $$;

-- 1 марта в 23:59 по Москве до ТО 15 марта ещё 14 дней — граница входит; 28 февраля — рано.
SELECT public.enqueue_maintenance_soon_events('2027-02-28T20:30:00Z', 14);
SELECT pg_temp.check(pg_temp.reminders('task') = 0, 'за 15 дней напоминания ещё нет');
SELECT public.enqueue_maintenance_soon_events('2027-02-28T21:30:00Z', 14);
SELECT pg_temp.check(pg_temp.reminders('task') = 1, 'за 14 дней по Москве есть, хотя по UTC ещё 28 февраля');
SELECT pg_temp.check(pg_temp.reminders('repair') = 0, 'обычная задача с тем же сроком напоминания не даёт');

SELECT public.enqueue_maintenance_soon_events('2027-03-05T09:00:00Z', 14);
SELECT pg_temp.check(pg_temp.reminders('task') = 1, 'второй раз о том же не напоминаем');

INSERT INTO ids SELECT 'event', id FROM integration_outbox WHERE event_type = 'task_maintenance_soon' AND aggregate_id = pg_temp.uid('task');
SELECT pg_temp.check((SELECT string_agg(recipient_address, ',') FROM public.load_email_event_plan(pg_temp.uid('event')) WHERE recipient_address LIKE 'soon-%')
    = 'soon-coord@test.local', 'письмо только работающему координатору');
SELECT pg_temp.check((SELECT string_agg(recipient_address, ',') FROM public.load_telegram_event_plan(pg_temp.uid('event')) WHERE recipient_address LIKE '81000%')
    = '8100001', 'сообщение тоже');
SELECT pg_temp.check((SELECT variables ->> 'periodFrom' = '2027-03-15' AND variables ->> 'siteName' = 'Скоро ТО: площадка'
    AND body_template LIKE '%{{periodFrom}}%' AND 'periodFrom' = ANY (allowed_variables)
   FROM public.load_email_event_plan(pg_temp.uid('event')) WHERE recipient_address = 'soon-coord@test.local'),
  'в письме дата начала и площадка');
INSERT INTO public.notification_preferences (user_id, event_code, channel, is_enabled) VALUES (pg_temp.uid('coord'), 'task_maintenance_soon', 'email', false);
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM public.load_email_event_plan(pg_temp.uid('event')) WHERE recipient_address = 'soon-coord@test.local'),
  'координатор может выключить такие письма');

-- Перенесли начало: придёт новое напоминание. Переведённая в «Новую» задача больше не напоминает.
UPDATE tasks SET deadline_from = '2027-03-20' WHERE id = pg_temp.uid('task');
SELECT public.enqueue_maintenance_soon_events('2027-03-07T09:00:00Z', 14);
SELECT pg_temp.check(pg_temp.reminders('task') = 2, 'после переноса начала приходит новое напоминание');
UPDATE tasks SET deadline_from = '2027-03-21', status_code = 'new' WHERE id = pg_temp.uid('task');
SELECT public.enqueue_maintenance_soon_events('2027-03-08T09:00:00Z', 14);
SELECT pg_temp.check(pg_temp.reminders('task') = 2, 'задача уже «Новая»: напоминать не о чем');

SELECT pg_temp.check(NOT has_function_privilege('authenticated', 'public.enqueue_maintenance_soon_events(timestamptz, integer)', 'execute')
    AND NOT has_function_privilege('anon', 'public.enqueue_maintenance_soon_events(timestamptz, integer)', 'execute')
    AND has_function_privilege('medtech_worker', 'public.enqueue_maintenance_soon_events(timestamptz, integer)', 'execute'),
  'напоминания ставит только служба');

ROLLBACK;
