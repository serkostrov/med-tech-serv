-- Роль «Менеджер-инициатор» отключена (миграция 0079).
-- Запуск на базе со всеми миграциями:
--   psql -v ON_ERROR_STOP=1 -f supabase/tests/initiator_role_off.sql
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
GRANT EXECUTE ON FUNCTION pg_temp.act_as(uuid), pg_temp.check(boolean, text) TO authenticated;

CREATE TEMP TABLE ids (k text PRIMARY KEY, id uuid);
GRANT SELECT ON ids TO authenticated;

DO $$
DECLARE manager uuid := gen_random_uuid(); coord uuid := gen_random_uuid();
BEGIN
  INSERT INTO auth.users (id, email, aud, role) VALUES
    (manager, 'role-off-init@test.local', 'authenticated', 'authenticated'),
    (coord, 'role-off-coord@test.local', 'authenticated', 'authenticated');
  INSERT INTO public.users (id, full_name, role, email, is_active, access_role_key) VALUES
    (manager, 'Отключённая роль: инициатор', 'initiator', 'role-off-init@test.local', true, 'initiator'),
    (coord, 'Отключённая роль: координатор', 'coordinator', 'role-off-coord@test.local', true, 'coordinator');
  INSERT INTO ids VALUES ('manager', manager), ('coord', coord);
END $$;

SELECT pg_temp.check((SELECT NOT is_active FROM access_roles WHERE key = 'initiator'), 'роль «Инициатор» отключена');
SELECT pg_temp.check(NOT EXISTS (SELECT 1 FROM access_roles WHERE base_role::text IN ('initiator', 'manager') AND is_active),
  'включённых ролей этого типа не осталось');
SELECT pg_temp.check((SELECT count(*) > 0 FROM access_role_permissions WHERE role_key = 'initiator'), 'права роли сохранены: её можно включить обратно');
SELECT pg_temp.check((SELECT bool_and(is_active) FROM access_roles WHERE key IN ('coordinator', 'engineer', 'warehouse', 'supervisor', 'admin')),
  'остальные роли работают');

SELECT pg_temp.act_as((SELECT id FROM ids WHERE k = 'manager'));
SELECT pg_temp.check(NOT public.app_has_permission('tasks.create') AND NOT public.app_has_permission('tasks.read_own'),
  'сотрудник с отключённой ролью ничего не может');
RESET ROLE;

SELECT pg_temp.act_as((SELECT id FROM ids WHERE k = 'coord'));
SELECT pg_temp.check(public.app_has_permission('tasks.create'), 'у координатора права прежние');
RESET ROLE;

-- Администратор включает роль обратно: права возвращаются без других изменений.
SELECT set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
UPDATE access_roles SET is_active = true WHERE key = 'initiator';
SELECT pg_temp.act_as((SELECT id FROM ids WHERE k = 'manager'));
SELECT pg_temp.check(public.app_has_permission('tasks.create'), 'после включения роль снова работает');
RESET ROLE;

ROLLBACK;
