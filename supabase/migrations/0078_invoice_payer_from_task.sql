-- 0078. Плательщик счёта — из задачи (созвон с заказчиком 28.11.2026, 46:56–49:42).
--
-- Заказчик: «площадка не всегда тождественна клиенту, на которого выставляют счёт».
-- Плательщик задачи — снимок на момент её создания (0001, раздел 0025), и координатор
-- может выбрать в задаче другого. Но счёт брал плательщика из прибора, каким он стал
-- к моменту выставления: выбор в задаче терялся, а прибор, переехавший к новому клиенту
-- после закрытия задачи, уводил счёт на этого клиента.
--
-- Теперь источник счёта — задача. Если у старой задачи плательщика нет, берётся
-- плательщик прибора, как раньше. Другой плательщик по-прежнему требует причину,
-- автора и право payer.override. Уже выставленные счета не меняются.

ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS source_task_id uuid REFERENCES public.tasks(id) ON DELETE RESTRICT;

COMMENT ON COLUMN public.invoices.source_task_id IS
  'Задача, из которой взят плательщик счёта (0078). Пусто у счетов до 0078: там источник — прибор (source_equipment_id).';

CREATE INDEX IF NOT EXISTS invoices_source_task_idx
  ON public.invoices (source_task_id) WHERE source_task_id IS NOT NULL;

ALTER TABLE public.invoices
  DROP CONSTRAINT IF EXISTS invoices_payer_snapshot_source_valid,
  ADD CONSTRAINT invoices_payer_snapshot_source_valid
    CHECK (payer_snapshot_source IN ('equipment', 'task', 'manual', 'override'));

-- ---------------------------------------------------------------------------
-- 1. Снимок плательщика: из задачи-источника, без неё — из прибора
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.fill_invoice_payer_snapshot()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  selected_payer payers%ROWTYPE;
  inherited uuid;
  has_source boolean;
  selection_changed boolean;
  snapshot_changed boolean;
BEGIN
  selection_changed := TG_OP = 'INSERT'
    OR NEW.payer_id IS DISTINCT FROM OLD.payer_id
    OR NEW.source_equipment_id IS DISTINCT FROM OLD.source_equipment_id
    OR NEW.source_task_id IS DISTINCT FROM OLD.source_task_id;
  snapshot_changed := TG_OP = 'UPDATE' AND (
    NEW.payer_name IS DISTINCT FROM OLD.payer_name
    OR NEW.payer_requisites IS DISTINCT FROM OLD.payer_requisites
    OR NEW.inherited_payer_id IS DISTINCT FROM OLD.inherited_payer_id
    OR NEW.payer_snapshot_source IS DISTINCT FROM OLD.payer_snapshot_source
    OR NEW.payer_override_reason IS DISTINCT FROM OLD.payer_override_reason
    OR NEW.payer_overridden_by IS DISTINCT FROM OLD.payer_overridden_by
    OR NEW.payer_overridden_at IS DISTINCT FROM OLD.payer_overridden_at
  );

  IF snapshot_changed AND NOT selection_changed THEN
    RAISE EXCEPTION 'Снимок плательщика счёта нельзя изменить без выбора нового плательщика'
      USING ERRCODE = '23514', CONSTRAINT = 'invoices_payer_snapshot_immutable';
  END IF;

  IF selection_changed THEN
    inherited := NULL;
    has_source := NEW.source_task_id IS NOT NULL OR NEW.source_equipment_id IS NOT NULL;
    IF NEW.source_task_id IS NOT NULL THEN
      SELECT coalesce(task.payer_id, equipment.current_payer_id), coalesce(NEW.source_equipment_id, task.equipment_id)
        INTO inherited, NEW.source_equipment_id
        FROM tasks AS task
        JOIN equipment ON equipment.id = task.equipment_id
       WHERE task.id = NEW.source_task_id
       FOR SHARE OF task, equipment;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Задача счёта не найдена: %', NEW.source_task_id
          USING ERRCODE = '23503';
      END IF;
    ELSIF NEW.source_equipment_id IS NOT NULL THEN
      SELECT equipment.current_payer_id INTO inherited
        FROM equipment
       WHERE equipment.id = NEW.source_equipment_id
       FOR SHARE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Прибор счёта не найден: %', NEW.source_equipment_id
          USING ERRCODE = '23503';
      END IF;
    END IF;

    IF has_source AND NEW.payer_id IS NULL THEN
      NEW.payer_id := inherited;
    END IF;
    NEW.inherited_payer_id := inherited;

    IF has_source AND NEW.payer_id IS DISTINCT FROM inherited THEN
      IF nullif(btrim(coalesce(NEW.payer_override_reason, '')), '') IS NULL
        OR NEW.payer_overridden_by IS NULL THEN
        RAISE EXCEPTION 'Для замены плательщика счёта обязательны автор и причина'
          USING ERRCODE = '23514', CONSTRAINT = 'invoices_payer_override_audit_required';
      END IF;
      IF NOT actor_can_override_payer(NEW.payer_overridden_by) THEN
        RAISE EXCEPTION 'Недостаточно прав для замены плательщика счёта'
          USING ERRCODE = '42501', CONSTRAINT = 'invoices_payer_override_forbidden';
      END IF;
      NEW.payer_snapshot_source := 'override';
      NEW.payer_override_reason := btrim(NEW.payer_override_reason);
      NEW.payer_overridden_at := coalesce(NEW.payer_overridden_at, clock_timestamp());
    ELSE
      NEW.payer_snapshot_source := CASE
        WHEN NEW.source_task_id IS NOT NULL THEN 'task'
        WHEN NEW.source_equipment_id IS NOT NULL THEN 'equipment'
        ELSE 'manual'
      END;
      NEW.payer_override_reason := NULL;
      NEW.payer_overridden_by := NULL;
      NEW.payer_overridden_at := NULL;
    END IF;

    SELECT * INTO selected_payer FROM payers WHERE id = NEW.payer_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Плательщик счёта не найден: %', NEW.payer_id
        USING ERRCODE = '23503';
    END IF;
    NEW.payer_name := selected_payer.name;
    NEW.payer_requisites := coalesce(selected_payer.requisites, '{}'::jsonb);
  END IF;

  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS invoices_payer_snapshot ON public.invoices;
CREATE TRIGGER invoices_payer_snapshot
  BEFORE INSERT OR UPDATE OF payer_id, source_equipment_id, source_task_id, payer_name, payer_requisites,
    inherited_payer_id, payer_snapshot_source, payer_override_reason,
    payer_overridden_by, payer_overridden_at
  ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.fill_invoice_payer_snapshot();

-- Автор замены перепроверяется и при смене задачи-источника (0016). У задач такого
-- столбца нет: обе стороны сравнения пусты, для них правило прежнее.
CREATE OR REPLACE FUNCTION public.set_payer_override_author()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  new_row jsonb := to_jsonb(NEW);
  old_row jsonb := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END;
  equipment_column text := CASE WHEN TG_TABLE_NAME = 'invoices' THEN 'source_equipment_id' ELSE 'equipment_id' END;
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.payer_overridden_by IS NOT NULL
     AND (TG_OP = 'INSERT'
          OR NEW.payer_overridden_by IS DISTINCT FROM OLD.payer_overridden_by
          OR new_row -> 'payer_id' IS DISTINCT FROM old_row -> 'payer_id'
          OR new_row -> 'source_task_id' IS DISTINCT FROM old_row -> 'source_task_id'
          OR new_row -> equipment_column IS DISTINCT FROM old_row -> equipment_column) THEN
    NEW.payer_overridden_by := auth.uid();
    -- Время замены ставит снимок плательщика (текущее), чтобы автор, причина и время совпадали.
    NEW.payer_overridden_at := NULL;
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS invoices_aa_override_author ON public.invoices;
CREATE TRIGGER invoices_aa_override_author
  BEFORE INSERT OR UPDATE OF payer_overridden_by, payer_id, source_equipment_id, source_task_id ON public.invoices
  FOR EACH ROW EXECUTE FUNCTION public.set_payer_override_author();

REVOKE EXECUTE ON FUNCTION public.set_payer_override_author() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. В одном счёте — задачи одного плательщика
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.validate_invoice_task_payer_snapshot()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  invoice_row invoices%ROWTYPE;
  task_status text;
  task_payer_id uuid;
BEGIN
  SELECT * INTO invoice_row FROM invoices WHERE id = NEW.invoice_id;
  SELECT task.status_code, coalesce(task.payer_id, equipment.current_payer_id)
    INTO task_status, task_payer_id
    FROM tasks task
    JOIN equipment ON equipment.id = task.equipment_id
   WHERE task.id = NEW.task_id
   FOR SHARE OF task, equipment;

  IF invoice_row.id IS NULL OR task_status IS NULL THEN
    RAISE EXCEPTION 'Счёт или задача связи не найдены'
      USING ERRCODE = '23503', CONSTRAINT = 'invoice_tasks_payer_snapshot_reference';
  END IF;
  IF task_status <> 'closed' THEN
    RAISE EXCEPTION 'Счёт можно связать только с закрытой задачей'
      USING ERRCODE = '23514', CONSTRAINT = 'invoice_tasks_closed_task_required';
  END IF;
  IF task_payer_id IS NULL THEN
    RAISE EXCEPTION 'Для счёта у задачи должен быть плательщик'
      USING ERRCODE = '23514', CONSTRAINT = 'invoice_tasks_equipment_payer_required';
  END IF;
  IF (invoice_row.source_task_id IS NULL AND invoice_row.source_equipment_id IS NULL)
    OR invoice_row.inherited_payer_id IS DISTINCT FROM task_payer_id THEN
    RAISE EXCEPTION 'У задач счёта должен быть один плательщик: для другого плательщика создайте отдельный счёт'
      USING ERRCODE = '23514', CONSTRAINT = 'invoice_tasks_payer_snapshot_mismatch';
  END IF;
  RETURN NULL;
END
$$;

-- ---------------------------------------------------------------------------
-- 3. Создание счёта: источник — задача (остальное как в 0040)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_invoice(
  p_payer_id uuid,
  p_task_ids uuid[],
  p_payer_override_reason text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  source_task uuid;
  invoice_id uuid;
  reason text := nullif(btrim(coalesce(p_payer_override_reason, '')), '');
  busy text;
BEGIN
  IF p_payer_id IS NULL THEN
    RAISE EXCEPTION 'Выберите плательщика' USING ERRCODE = '23514';
  END IF;
  IF p_task_ids IS NULL OR cardinality(p_task_ids) = 0 THEN
    RAISE EXCEPTION 'Выберите хотя бы одну закрытую задачу' USING ERRCODE = '23514';
  END IF;
  IF (SELECT count(*) FROM public.tasks WHERE id = ANY (p_task_ids)) <> cardinality(ARRAY(SELECT DISTINCT unnest(p_task_ids))) THEN
    RAISE EXCEPTION 'Задачи счёта не найдены или недоступны' USING ERRCODE = '42501';
  END IF;

  -- Задача входит только в один действующий счёт: называем занятые задачи и их счета.
  SELECT string_agg(format('%s (счёт %s)', task.number, invoice.number), ', ' ORDER BY task.number)
    INTO busy
    FROM public.invoice_tasks AS link
    JOIN public.invoices AS invoice ON invoice.id = link.invoice_id
    JOIN public.tasks AS task ON task.id = link.task_id
   WHERE link.task_id = ANY (p_task_ids)
     AND link.invoice_active;
  IF busy IS NOT NULL THEN
    RAISE EXCEPTION 'Эти задачи уже есть в действующих счетах: %. Одна задача входит только в один счёт: чтобы выставить её заново, сначала отмените прежний счёт.', busy
      USING ERRCODE = '23505';
  END IF;

  -- (0078) Задача-источник снимка: сначала та, чей плательщик совпадает с выбранным,
  -- затем любая с плательщиком. Порядок задан, результат не зависит от запроса.
  SELECT task.id INTO source_task
    FROM public.tasks AS task
    JOIN public.equipment AS equipment ON equipment.id = task.equipment_id
   WHERE task.id = ANY (p_task_ids)
     AND coalesce(task.payer_id, equipment.current_payer_id) IS NOT NULL
   ORDER BY (coalesce(task.payer_id, equipment.current_payer_id) = p_payer_id) DESC, task.id
   LIMIT 1;
  IF source_task IS NULL THEN
    RAISE EXCEPTION 'У выбранных задач не указан плательщик' USING ERRCODE = '23514';
  END IF;

  INSERT INTO public.invoices (payer_id, status, source_task_id, payer_override_reason, payer_overridden_by)
  VALUES (p_payer_id, 'draft', source_task, reason, CASE WHEN reason IS NULL THEN NULL ELSE auth.uid() END)
  RETURNING id INTO invoice_id;

  BEGIN
    INSERT INTO public.invoice_tasks (invoice_id, task_id)
    SELECT invoice_id, task_id FROM (SELECT DISTINCT unnest(p_task_ids) AS task_id) AS selected;
  EXCEPTION WHEN unique_violation THEN
    -- Другой сотрудник только что выставил счёт по этой же задаче.
    RAISE EXCEPTION 'Задачу только что включили в другой счёт. Выберите задачи заново.'
      USING ERRCODE = '23505';
  END;

  -- Отложенная проверка снимка срабатывает сейчас, а не при завершении запроса:
  -- ошибка откатит и счёт, и привязки, и придёт понятным сообщением.
  SET CONSTRAINTS invoice_tasks_payer_snapshot_valid IMMEDIATE;

  -- (0040) Позиции: работы по прайсу и установленные запчасти.
  PERFORM public.rebuild_invoice_items(invoice_id);
  RETURN invoice_id;
END
$$;

REVOKE ALL ON FUNCTION public.create_invoice(uuid, uuid[], text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_invoice(uuid, uuid[], text) TO authenticated;

COMMENT ON FUNCTION public.create_invoice(uuid, uuid[], text) IS
  'Счёт по закрытым задачам одной транзакцией (0015, 0024, 0040, 0078): плательщик — из задачи, привязывает задачи, следит, чтобы задача не попала в два действующих счёта, и сразу собирает позиции — работы по прайсу и установленные запчасти.';

NOTIFY pgrst, 'reload schema';
