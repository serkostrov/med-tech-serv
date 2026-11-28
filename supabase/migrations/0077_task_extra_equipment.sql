-- Несколько приборов в одной задаче (Сергей, 28.11: «Можно ли в задачу включить несколько
-- приборов. Пока у вас одно сервисное обращение (задача) — один прибор»).
--
-- Что делаем — так же, как с видами работ (0060).
--   1. У задачи остаётся основной прибор (equipment_id): от него ничего не ломается —
--      плательщик и площадка, показание счётчика при закрытии, план ТО, запчасти, счёт.
--      К нему добавляется список дополнительных приборов (extra_equipment_ids).
--      Основной в список не попадает, повторы и пустые значения убираются сами.
--   2. Каждый прибор из списка должен быть в базе — иначе отказ по-русски. Не больше 50.
--   3. Менять список после создания может тот, кто ведёт задачи (tasks.write), — как основной
--      прибор. При создании список задаёт тот, кто создаёт задачу.
--   4. Удалили прибор из базы — он сам уходит из списков задач (основной и так обнуляется).
--   5. Задачи прибора: отбор по прибору находит и основной, и дополнительный (индекс GIN).
--   6. Отчёт: в разрезе «Приборы» задача считается у каждого своего прибора.

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS extra_equipment_ids uuid[] NOT NULL DEFAULT '{}';

COMMENT ON COLUMN public.tasks.extra_equipment_ids IS
  'Дополнительные приборы задачи (0077), кроме основного equipment_id. Без повторов и без основного, не больше 50.';

-- ---------------------------------------------------------------------------
-- 1. Порядок в списке и проверка по базе
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.normalize_task_extra_equipment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  missing uuid;
BEGIN
  -- Пустые значения, повторы и основной прибор убираем молча: так форма собирает список.
  -- Порядок — как выбирали.
  NEW.extra_equipment_ids := coalesce((
    SELECT array_agg(item.id ORDER BY item.first_position)
      FROM (
        SELECT source.id, min(source.position) AS first_position
          FROM unnest(coalesce(NEW.extra_equipment_ids, '{}')) WITH ORDINALITY AS source(id, position)
         WHERE source.id IS NOT NULL
           AND source.id IS DISTINCT FROM NEW.equipment_id
         GROUP BY source.id
      ) AS item
  ), '{}');

  IF cardinality(NEW.extra_equipment_ids) > 50 THEN
    RAISE EXCEPTION 'В задаче не больше 50 дополнительных приборов: для большего числа создайте ещё одну задачу'
      USING ERRCODE = '23514';
  END IF;

  -- Проверяем по таблице в обход правил строк: прибор может быть не виден создающему
  -- (например, инициатору), но существовать. Сам список ничего о приборе не раскрывает.
  SELECT item.id INTO missing
    FROM unnest(NEW.extra_equipment_ids) AS item(id)
   WHERE NOT EXISTS (SELECT 1 FROM public.equipment AS device WHERE device.id = item.id)
   LIMIT 1;
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'Одного из приборов нет в базе: выберите приборы из списка заново'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END
$$;

REVOKE EXECUTE ON FUNCTION public.normalize_task_extra_equipment() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.normalize_task_extra_equipment() IS
  'Дополнительные приборы задачи (0077): без пустых, без повторов и без основного, не больше 50, каждый — из таблицы equipment.';

DROP TRIGGER IF EXISTS tasks_extra_equipment_normalize ON public.tasks;
CREATE TRIGGER tasks_extra_equipment_normalize
  BEFORE INSERT OR UPDATE OF extra_equipment_ids, equipment_id ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.normalize_task_extra_equipment();

-- ---------------------------------------------------------------------------
-- 2. Кто меняет
-- ---------------------------------------------------------------------------

-- Основной прибор координатору оставляет страж 0009. Дополнительные — тем же правилом,
-- отдельным триггером. Уборка удалённого прибора (раздел 3) идёт мимо стража.
CREATE OR REPLACE FUNCTION public.guard_task_extra_equipment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.extra_equipment_ids IS DISTINCT FROM OLD.extra_equipment_ids
     AND coalesce(current_setting('app.equipment_cleanup', true), 'off') <> 'on'
     AND NOT public.app_has_permission('tasks.write') THEN
    RAISE EXCEPTION 'Недостаточно прав: приборы задачи меняет координатор'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

REVOKE EXECUTE ON FUNCTION public.guard_task_extra_equipment() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS tasks_extra_equipment_guard ON public.tasks;
CREATE TRIGGER tasks_extra_equipment_guard
  BEFORE UPDATE OF extra_equipment_ids ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.guard_task_extra_equipment();

-- ---------------------------------------------------------------------------
-- 3. Удалённый прибор уходит из списков
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.forget_deleted_task_equipment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  outer_flag text := coalesce(current_setting('app.equipment_cleanup', true), 'off');
BEGIN
  PERFORM set_config('app.equipment_cleanup', 'on', true);
  UPDATE public.tasks AS task
     SET extra_equipment_ids = array_remove(task.extra_equipment_ids, OLD.id)
   WHERE task.extra_equipment_ids @> ARRAY[OLD.id];
  PERFORM set_config('app.equipment_cleanup', outer_flag, true);
  RETURN OLD;
END
$$;

REVOKE EXECUTE ON FUNCTION public.forget_deleted_task_equipment() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS equipment_forget_in_tasks ON public.equipment;
CREATE TRIGGER equipment_forget_in_tasks
  AFTER DELETE ON public.equipment
  FOR EACH ROW EXECUTE FUNCTION public.forget_deleted_task_equipment();

-- Отбор задач по прибору находит и основной, и дополнительный.
CREATE INDEX IF NOT EXISTS tasks_extra_equipment_idx ON public.tasks USING gin (extra_equipment_ids);

-- ---------------------------------------------------------------------------
-- 4. Отчёт: задача у каждого своего прибора
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.report_task_breakdown(p_from date, p_to date)
RETURNS TABLE (
  section text,
  item_code text,
  item_name text,
  task_count integer,
  closed_count integer,
  overdue_count integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH period AS (
    SELECT * FROM public.report_period_tasks(p_from, p_to)
  ), cuts AS (
    SELECT 'status' AS section, task.status_code AS item_code,
           coalesce(status.name, task.status_code) AS item_name,
           task.is_closed, task.is_overdue
      FROM period AS task
      LEFT JOIN public.task_statuses AS status ON status.code = task.status_code
    UNION ALL
    -- Задача с несколькими видами работ считается в каждом своём виде (0060): «инсталляция
    -- и ремонт» — одна заявка и в инсталляции, и в ремонте. Сумма разреза может быть
    -- больше числа заявок, доли интерфейс считает от числа заявок периода.
    SELECT 'work_type', kind.code,
           coalesce(work_type.name, kind.code),
           task.is_closed, task.is_overdue
      FROM period AS task
      JOIN public.tasks AS source ON source.id = task.task_id
      CROSS JOIN LATERAL unnest(ARRAY[source.work_type_code] || source.extra_work_type_codes) AS kind(code)
      LEFT JOIN public.work_types AS work_type ON work_type.code = kind.code
    UNION ALL
    SELECT 'month', task.created_month, task.created_month, task.is_closed, task.is_overdue
      FROM period AS task
    UNION ALL
    -- Откуда задача (встреча 16.11, 46:03): из плана ТО или разовая заявка (письмо, вручную).
    SELECT 'source',
           CASE WHEN source.is_maintenance_plan THEN 'plan' ELSE 'single' END,
           CASE WHEN source.is_maintenance_plan THEN 'Из плана ТО' ELSE 'Разовая заявка' END,
           task.is_closed, task.is_overdue
      FROM period AS task
      JOIN public.tasks AS source ON source.id = task.task_id
    UNION ALL
    SELECT 'reason', coalesce(task.reason_code, 'unset'),
           CASE WHEN task.reason_code IS NULL THEN 'Причина не указана'
                ELSE coalesce(reason.name, 'Причина') END,
           task.is_closed, task.is_overdue
      FROM period AS task
      LEFT JOIN public.task_reasons AS reason ON reason.code = task.reason_code
    UNION ALL
    SELECT 'modifier', coalesce(task.work_modifier::text, 'unset'),
           CASE task.work_modifier
             WHEN 'G' THEN 'Г · гарантийные работы'
             WHEN 'N' THEN 'Н · вина пользователя'
             ELSE 'Не отмечено'
           END,
           task.is_closed, task.is_overdue
      FROM period AS task
    UNION ALL
    -- Названия: «не указан» говорим только тогда, когда ссылки в задаче и правда нет.
    -- Если ссылка есть, а строки не видно (правила строк справочника строже, чем задач),
    -- пишем родовое слово — сказать «не указан» значило бы соврать про данные.
    -- Задача с несколькими приборами (0077) считается у каждого своего прибора.
    SELECT 'equipment', coalesce(device.id::text, 'unset'),
           CASE
             WHEN device.id IS NULL THEN 'Прибор не указан'
             ELSE coalesce(nullif(concat_ws(' · ',
                    nullif(concat_ws(' ', maker.name, model.name), ''),
                    equipment.serial_number), ''), 'Прибор')
           END,
           task.is_closed, task.is_overdue
      FROM period AS task
      JOIN public.tasks AS source ON source.id = task.task_id
      CROSS JOIN LATERAL (
        SELECT task.equipment_id AS id
        UNION ALL
        SELECT extra.id FROM unnest(source.extra_equipment_ids) AS extra(id)
      ) AS device
      LEFT JOIN public.equipment AS equipment ON equipment.id = device.id
      LEFT JOIN public.equipment_models AS model ON model.id = equipment.model_id
      LEFT JOIN public.manufacturers AS maker ON maker.id = equipment.manufacturer_id
    UNION ALL
    SELECT 'site', coalesce(task.site_id::text, 'unset'),
           CASE WHEN task.site_id IS NULL THEN 'Площадка не указана'
                ELSE coalesce(site.name, 'Площадка') END,
           task.is_closed, task.is_overdue
      FROM period AS task
      LEFT JOIN public.sites AS site ON site.id = task.site_id
    UNION ALL
    SELECT 'engineer', coalesce(task.engineer_id::text, 'unset'),
           CASE WHEN task.engineer_id IS NULL THEN 'Инженер не назначен'
                ELSE coalesce(engineer.full_name, 'Инженер') END,
           task.is_closed, task.is_overdue
      FROM period AS task
      LEFT JOIN public.users AS engineer ON engineer.id = task.engineer_id
  )
  SELECT
    cuts.section,
    cuts.item_code,
    cuts.item_name,
    count(*)::integer,
    count(*) FILTER (WHERE cuts.is_closed)::integer,
    count(*) FILTER (WHERE cuts.is_overdue)::integer
    FROM cuts
   GROUP BY cuts.section, cuts.item_code, cuts.item_name
   -- Сверху самые частые: интерфейс рисует полосы в этом порядке, месяцы он
   -- раскладывает сам по календарю.
   ORDER BY cuts.section, count(*) DESC, cuts.item_name
$$;

COMMENT ON FUNCTION public.report_task_breakdown(date, date) IS
  'Разбивки отчёта по задачам за период (0044, 0060, 0070, 0077): section = status | work_type | month | source | reason | modifier | equipment | site | engineer. В разрезе work_type задача считается в каждом своём виде работ, в разрезе equipment — у каждого своего прибора (основного и дополнительных).';

NOTIFY pgrst, 'reload schema';
