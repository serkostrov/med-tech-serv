-- 0082. Уведомления в MAX (созвон с заказчиком 28.11.2026, 21:56–23:21).
--
-- Заказчик: «точно будем работать не в Telegram, это будет MAX 100 % и почта». Канал max
-- в базе заложен с самого начала (notification_channel), но номера сотрудника в MAX и
-- плана рассылки не было.
--
-- 1. users.max_user_id — номер сотрудника в MAX. Бот присылает его, когда сотрудник нажимает
--    «Начать». Свой номер сотрудник вписывает через set_my_max_user_id, чужие меняет
--    администратор: так же, как номер чата Telegram (0021).
-- 2. load_messenger_event_plan — один план рассылки для мессенджеров: кому и о чём писать
--    (0029, 0081), различается только номер. Планы Telegram и MAX зовут её, чтобы правила
--    не разошлись. Telegram остаётся в службе, но выключен.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS max_user_id text;

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_max_user_id_valid,
  ADD CONSTRAINT users_max_user_id_valid CHECK (max_user_id IS NULL OR max_user_id ~ '^[0-9]{1,19}$');

COMMENT ON COLUMN public.users.max_user_id IS
  'Номер сотрудника в мессенджере MAX (0082): бот компании присылает его после «Начать». Пусто — в MAX не пишем.';

CREATE OR REPLACE FUNCTION public.guard_user_restricted_columns()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.app_has_permission('users.write') THEN
    RETURN NEW;
  END IF;
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.role IS DISTINCT FROM OLD.role
     OR NEW.access_role_key IS DISTINCT FROM OLD.access_role_key
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.site_id IS DISTINCT FROM OLD.site_id
     OR (NEW.telegram_chat_id IS DISTINCT FROM OLD.telegram_chat_id
         -- Метки может не быть вовсе (свежее соединение): тогда это NULL, а не 'on', и смена запрещена.
         AND NOT (OLD.id = auth.uid() AND coalesce(current_setting('app.own_telegram_chat', true), '') = 'on'))
     -- (0082) Свой номер MAX — так же, только через set_my_max_user_id.
     OR (NEW.max_user_id IS DISTINCT FROM OLD.max_user_id
         AND NOT (OLD.id = auth.uid() AND coalesce(current_setting('app.own_max_user', true), '') = 'on'))
     OR NEW.manager_id IS DISTINCT FROM OLD.manager_id
  THEN
    RAISE EXCEPTION 'Недостаточно прав: роль и учётные данные сотрудника меняет администратор'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

REVOKE EXECUTE ON FUNCTION public.guard_user_restricted_columns() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_my_max_user_id(p_user_id text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  me uuid := auth.uid();
  max_user text := nullif(btrim(coalesce(p_user_id, '')), '');
  saved text;
  changed integer;
BEGIN
  IF me IS NULL THEN
    RAISE EXCEPTION 'Войдите в систему, чтобы сохранить номер MAX' USING ERRCODE = '42501';
  END IF;
  IF max_user IS NOT NULL AND max_user !~ '^[0-9]{1,19}$' THEN
    RAISE EXCEPTION 'Номер MAX состоит только из цифр: скопируйте его из ответа бота' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.own_max_user', 'on', true);
  UPDATE public.users SET max_user_id = max_user WHERE id = me AND is_active RETURNING max_user_id INTO saved;
  GET DIAGNOSTICS changed = ROW_COUNT;
  PERFORM set_config('app.own_max_user', 'off', true);
  IF changed = 0 THEN
    RAISE EXCEPTION 'Профиль не найден или отключён' USING ERRCODE = 'P0001';
  END IF;
  RETURN saved;
END
$$;

REVOKE ALL ON FUNCTION public.set_my_max_user_id(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_my_max_user_id(text) TO authenticated;
COMMENT ON FUNCTION public.set_my_max_user_id(text) IS
  'Сотрудник сохраняет свой номер MAX из «Моего профиля» (0082); чужой номер так не поменять.';

-- ---------------------------------------------------------------------------
-- План рассылки для мессенджеров
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.load_messenger_event_plan(p_event_id uuid, p_channel public.notification_channel)
 RETURNS TABLE(recipient_user_id uuid, recipient_address text, recipient_name text, subject_template text, body_template text, allowed_variables text[], task_id uuid, variables jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  WITH messenger_users AS (
    -- Номер сотрудника в нужном мессенджере. Остальные правила рассылки у них общие.
    SELECT account.id, account.role, account.is_active, account.full_name,
           CASE p_channel WHEN 'telegram' THEN account.telegram_chat_id WHEN 'max' THEN account.max_user_id END AS messenger_address
      FROM public.users AS account
  ), event AS (
    SELECT queued.id, queued.event_type, queued.aggregate_type, queued.aggregate_id, queued.payload
      FROM public.integration_outbox queued
     WHERE queued.id = p_event_id AND queued.aggregate_type IN ('task', 'stock_reservation')
  ), task_context AS (
    SELECT event.event_type, event.payload, task.id, task.number, task.title,
           task.deadline_from, task.deadline_to, task.rework_comment,
           task.engineer_id, task.initiator_id, task.contact_name,
           task.contact_email, task.site_id, engineer.full_name AS engineer_name,
           site.name AS site_name
      FROM event
      JOIN public.tasks task ON task.id = event.aggregate_id
      LEFT JOIN public.users engineer ON engineer.id = task.engineer_id
      LEFT JOIN public.sites site ON site.id = task.site_id
     WHERE event.aggregate_type = 'task'
  ), candidates AS (
    -- Инициатор получает подтверждение, назначение, принятие и результат.
    SELECT context.event_type, context.id AS task_id, user_account.id AS user_id,
           user_account.messenger_address AS address, user_account.full_name AS display_name,
           context.payload, context.number, context.title, context.deadline_from,
           context.deadline_to, context.rework_comment, context.engineer_name,
           context.site_name
      FROM task_context context
      JOIN messenger_users user_account ON user_account.id = context.initiator_id
       AND user_account.is_active AND nullif(btrim(user_account.messenger_address), '') IS NOT NULL
     WHERE context.event_type IN (
       'task_application_accepted', 'task_engineer_assigned',
       'task_engineer_accepted', 'task_work_completed'
     )
    UNION ALL
    -- Координаторы получают подтверждение принятия, в том числе для задач ТО.
    SELECT context.event_type, context.id, user_account.id, user_account.messenger_address,
           user_account.full_name, context.payload, context.number, context.title,
           context.deadline_from, context.deadline_to, context.rework_comment,
           context.engineer_name, context.site_name
      FROM task_context context
      JOIN messenger_users user_account ON user_account.role = 'coordinator'
       AND user_account.is_active AND nullif(btrim(user_account.messenger_address), '') IS NOT NULL
     WHERE context.event_type = 'task_engineer_accepted'
    UNION ALL
    -- Инженер получает назначение и комментарий возврата.
    SELECT context.event_type, context.id, user_account.id, user_account.messenger_address,
           user_account.full_name, context.payload, context.number, context.title,
           context.deadline_from, context.deadline_to, context.rework_comment,
           context.engineer_name, context.site_name
      FROM task_context context
      JOIN messenger_users user_account ON user_account.id = context.engineer_id
       AND user_account.is_active AND nullif(btrim(user_account.messenger_address), '') IS NOT NULL
     WHERE context.event_type IN ('task_engineer_assigned', 'task_rework_requested')
    UNION ALL
    -- Просрочка эскалируется всем активным руководителям.
    SELECT context.event_type, context.id, user_account.id, user_account.messenger_address,
           user_account.full_name, context.payload, context.number, context.title,
           context.deadline_from, context.deadline_to, context.rework_comment,
           context.engineer_name, context.site_name
      FROM task_context context
      JOIN messenger_users user_account ON user_account.role = 'supervisor'
       AND user_account.is_active AND nullif(btrim(user_account.messenger_address), '') IS NOT NULL
     WHERE context.event_type = 'task_overdue'
    UNION ALL
    -- (0081) Скоро плановое ТО: координатор решает, переводить ли задачу в «Новую» раньше срока.
    SELECT context.event_type, context.id, user_account.id, user_account.messenger_address,
           user_account.full_name, context.payload, context.number, context.title,
           context.deadline_from, context.deadline_to, context.rework_comment,
           context.engineer_name, context.site_name
      FROM task_context context
      JOIN messenger_users user_account ON user_account.role = 'coordinator'
       AND user_account.is_active AND nullif(btrim(user_account.messenger_address), '') IS NOT NULL
     WHERE context.event_type = 'task_maintenance_soon'
  ), enabled AS (
    SELECT candidate.*
      FROM candidates candidate
      LEFT JOIN public.notification_preferences preference
        ON preference.user_id = candidate.user_id
       AND preference.event_code = candidate.event_type
       AND preference.channel = p_channel
     WHERE coalesce(preference.is_enabled, true)
  ), deduplicated AS (
    SELECT DISTINCT ON (btrim(address)) *
      FROM enabled
     ORDER BY btrim(address), user_id NULLS LAST
  ), stock_context AS (
    -- Как в плане почты: резерв по договору задачи не имеет и адресата не даёт.
    SELECT event.event_type, task.id AS task_id, task.number AS task_number,
           task.title AS task_title, task.engineer_id, site.name AS site_name,
           engineer.full_name AS engineer_name,
           reservation.number AS reservation_number,
           part.article_number AS part_article, part.name AS part_name,
           trim_scale(reservation.quantity)::text AS quantity,
           CASE reservation.part_condition
             WHEN 'N' THEN 'новая'
             WHEN 'G' THEN 'гарантийная'
             WHEN 'B' THEN 'б/у'
           END AS condition_label
      FROM event
      JOIN public.stock_reservations reservation ON reservation.id = event.aggregate_id
      JOIN public.parts part ON part.id = reservation.part_id
      JOIN public.tasks task ON task.id = reservation.task_id
      LEFT JOIN public.users engineer ON engineer.id = task.engineer_id
      LEFT JOIN public.sites site ON site.id = task.site_id
     WHERE event.aggregate_type = 'stock_reservation'
  ), stock_candidates AS (
    -- Новый резерв собирает склад: сообщение идёт всем активным кладовщикам.
    SELECT context.event_type, context.task_id, user_account.id AS user_id,
           user_account.messenger_address AS address, user_account.full_name AS display_name,
           context.task_number, context.task_title, context.site_name,
           context.engineer_name, context.reservation_number, context.part_article,
           context.part_name, context.quantity, context.condition_label
      FROM stock_context context
      JOIN messenger_users user_account ON user_account.role = 'warehouse'
       AND user_account.is_active AND nullif(btrim(user_account.messenger_address), '') IS NOT NULL
     WHERE context.event_type = 'stock_reservation_created'
    UNION ALL
    -- «Можно забрать» нужно одному человеку: инженеру задачи.
    SELECT context.event_type, context.task_id, user_account.id,
           user_account.messenger_address, user_account.full_name,
           context.task_number, context.task_title, context.site_name,
           context.engineer_name, context.reservation_number, context.part_article,
           context.part_name, context.quantity, context.condition_label
      FROM stock_context context
      JOIN messenger_users user_account ON user_account.id = context.engineer_id
       AND user_account.is_active AND nullif(btrim(user_account.messenger_address), '') IS NOT NULL
     WHERE context.event_type = 'stock_reservation_ready'
  ), stock_enabled AS (
    SELECT candidate.*
      FROM stock_candidates candidate
      LEFT JOIN public.notification_preferences preference
        ON preference.user_id = candidate.user_id
       AND preference.event_code = candidate.event_type
       AND preference.channel = p_channel
     WHERE coalesce(preference.is_enabled, true)
  ), stock_deduplicated AS (
    SELECT DISTINCT ON (btrim(address)) *
      FROM stock_enabled
     ORDER BY btrim(address), user_id
  ), plan AS (
    SELECT deduplicated.user_id, btrim(deduplicated.address) AS address,
           deduplicated.display_name, template.subject_template AS subject_text,
           template.body_template AS body_text, template.allowed_variables AS allowed,
           deduplicated.task_id AS task,
           jsonb_strip_nulls(jsonb_build_object(
             'recipientName', deduplicated.display_name,
             'taskNumber', deduplicated.number,
             'taskTitle', deduplicated.title,
             'siteName', deduplicated.site_name,
             'engineerName', coalesce(deduplicated.engineer_name, 'не назначен'),
             'periodFrom', deduplicated.deadline_from,
             'periodTo', deduplicated.deadline_to,
             'reworkComment', coalesce(deduplicated.payload ->> 'reworkComment', deduplicated.rework_comment),
             'taskId', deduplicated.task_id
           )) AS vars
      FROM deduplicated
      JOIN public.notification_templates template
        ON template.code = deduplicated.event_type AND template.is_active
    UNION ALL
    SELECT stock.user_id, btrim(stock.address), stock.display_name,
           template.subject_template, template.body_template, template.allowed_variables,
           stock.task_id,
           jsonb_strip_nulls(jsonb_build_object(
             'recipientName', stock.display_name,
             'reservationNumber', stock.reservation_number,
             'partArticle', stock.part_article,
             'partName', stock.part_name,
             'quantity', stock.quantity,
             'condition', stock.condition_label,
             'taskNumber', stock.task_number,
             'taskTitle', stock.task_title,
             'siteName', stock.site_name,
             'engineerName', coalesce(stock.engineer_name, 'не назначен'),
             'taskId', stock.task_id
           ))
      FROM stock_deduplicated stock
      JOIN public.notification_templates template
        ON template.code = stock.event_type AND template.is_active
  )
  SELECT plan.user_id, plan.address, plan.display_name, plan.subject_text,
         plan.body_text, plan.allowed, plan.task, plan.vars
    FROM plan
   ORDER BY btrim(plan.address)
$function$;

CREATE OR REPLACE FUNCTION public.load_telegram_event_plan(p_event_id uuid)
 RETURNS TABLE(recipient_user_id uuid, recipient_address text, recipient_name text, subject_template text, body_template text, allowed_variables text[], task_id uuid, variables jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$ SELECT * FROM public.load_messenger_event_plan(p_event_id, 'telegram'::public.notification_channel) $function$;

CREATE OR REPLACE FUNCTION public.load_max_event_plan(p_event_id uuid)
 RETURNS TABLE(recipient_user_id uuid, recipient_address text, recipient_name text, subject_template text, body_template text, allowed_variables text[], task_id uuid, variables jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$ SELECT * FROM public.load_messenger_event_plan(p_event_id, 'max'::public.notification_channel) $function$;

-- Общую функцию напрямую не зовёт никто: только планы каналов, от владельца схемы.
REVOKE ALL ON FUNCTION public.load_messenger_event_plan(uuid, public.notification_channel) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.load_messenger_event_plan(uuid, public.notification_channel) FROM medtech_api, medtech_backup, medtech_worker;
REVOKE ALL ON FUNCTION public.load_telegram_event_plan(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.load_telegram_event_plan(uuid) TO medtech_worker;
REVOKE ALL ON FUNCTION public.load_max_event_plan(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.load_max_event_plan(uuid) FROM medtech_api, medtech_backup;
GRANT EXECUTE ON FUNCTION public.load_max_event_plan(uuid) TO medtech_worker;

COMMENT ON FUNCTION public.load_messenger_event_plan(uuid, public.notification_channel) IS
  'План рассылки события в мессенджер (0082): адресаты и шаблоны общие, отличается только номер сотрудника.';
COMMENT ON FUNCTION public.load_max_event_plan(uuid) IS 'План рассылки события в MAX для службы уведомлений (0082).';

NOTIFY pgrst, 'reload schema';
