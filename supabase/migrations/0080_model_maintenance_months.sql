-- 0080. Период ТО у модели прибора (созвон с заказчиком 28.11.2026, 24:16–25:45).
--
-- Заказчик: «у каждого прибора по технической документации определённые периоды ТО…
-- мы закрываем задачу по инсталляции, и всплывает окошко: создать задачи на плановое ТО
-- или нет». Период задаёт модель, поэтому хранится в справочнике моделей. Когда координатор
-- принимает инсталляцию, окно берёт период отсюда и предлагает сроки ТО на год вперёд.
-- Без согласия координатора задачи не создаются. Пусто — период не указан.

ALTER TABLE public.equipment_models
  ADD COLUMN IF NOT EXISTS maintenance_months smallint;

ALTER TABLE public.equipment_models
  DROP CONSTRAINT IF EXISTS equipment_models_maintenance_months_valid,
  ADD CONSTRAINT equipment_models_maintenance_months_valid
    CHECK (maintenance_months IS NULL OR maintenance_months BETWEEN 1 AND 60);

COMMENT ON COLUMN public.equipment_models.maintenance_months IS
  'Период ТО по документации модели, в месяцах (0080). Пусто — не указан. По нему предлагаются плановые ТО после инсталляции.';

NOTIFY pgrst, 'reload schema';
