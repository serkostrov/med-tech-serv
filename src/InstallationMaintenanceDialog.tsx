import { useEffect, useState, type FormEvent } from "react";
import { formatDisplayDate } from "./date-format.js";
import { formatRussianCount } from "./equipment-changes.js";
import { equipmentOptionTitle } from "./equipment-options.js";
import { maintenancePeriodsAfter, mergeMaintenanceYear, parseMaintenanceMonths, type MaintenancePeriod } from "./installation-maintenance.js";
import { m2Api, type EquipmentApiRecord } from "./m2-api.js";
import { DatePicker, DialogForm, toast } from "./ui.js";

const TASK_FORMS = ["задача ТО", "задачи ТО", "задач ТО"] as const;

/** Окно после приёма инсталляции: создать плановые ТО или нет (созвон 28.11, 25:31–25:45). */
export function InstallationMaintenanceDialog({ open, devices, installedOn, onOpenChange }: {
  readonly open: boolean;
  readonly devices: readonly EquipmentApiRecord[];
  readonly installedOn: string;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const [startDate, setStartDate] = useState(installedOn);
  const [months, setMonths] = useState<Readonly<Record<string, string>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setStartDate(installedOn);
    setError(null);
    setMonths({});
    let current = true;
    // Период — из справочника моделей. Не загрузился или не указан: координатор впишет сам.
    void m2Api.listCatalogValues("equipment-models").then((models) => {
      if (!current) return;
      const byModel = new Map(models.map((model) => [model.id, model.attributes.maintenanceMonths]));
      setMonths(Object.fromEntries(devices.map((device) => {
        const value = device.modelId ? byModel.get(device.modelId) : null;
        return [device.id, typeof value === "number" && value > 0 ? String(value) : ""];
      })));
    }).catch(() => undefined);
    return () => { current = false; };
    // Список приборов задан карточкой задачи: перечитываем только при открытии окна.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const plan = devices.map((device) => {
    const raw = months[device.id] ?? "";
    const value = parseMaintenanceMonths(raw);
    return { device, raw, wrong: Boolean(raw.trim()) && value === null, periods: value && startDate ? maintenancePeriodsAfter(startDate, value) : [] };
  });
  const total = plan.reduce((sum, item) => sum + item.periods.length, 0);

  const createForDevice = async (device: EquipmentApiRecord, periods: readonly MaintenancePeriod[]) => {
    let created = 0;
    let skipped = 0;
    for (const year of [...new Set(periods.map((period) => Number(period.periodFrom.slice(0, 4))))]) {
      const existing = (await m2Api.maintenancePlans(year, "equipment", { equipmentId: device.id })).items.filter((item) => item.equipmentId === device.id && item.year === year);
      const merged = mergeMaintenanceYear(existing, periods.filter((period) => Number(period.periodFrom.slice(0, 4)) === year));
      skipped += merged.skipped.length;
      if (merged.added.length === 0) continue;
      const saved = await m2Api.replaceMaintenancePlan({ equipmentId: device.id, year, periods: merged.periods });
      const ids = saved.items
        .filter((item) => item.equipmentId === device.id && item.status === "planned" && merged.added.some((period) => period.periodFrom === item.periodFrom && period.periodTo === item.periodTo))
        .map((item) => item.id);
      // Без новых периодов вызов создал бы задачи по всему плану года, поэтому только по своим.
      if (ids.length === 0) continue;
      const result = await m2Api.generateMaintenanceTasks(year, ids);
      created += result.created.length;
      const failure = result.failures[0];
      if (failure) throw new Error(failure.error);
    }
    return { created, skipped };
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (plan.some((item) => item.wrong)) { setError("Период ТО — целое число месяцев от 1 до 60"); return; }
    if (total === 0) { setError("Укажите период ТО хотя бы у одного прибора"); return; }
    setSaving(true);
    setError(null);
    let created = 0;
    let skipped = 0;
    try {
      for (const item of plan) {
        const result = await createForDevice(item.device, item.periods);
        created += result.created;
        skipped += result.skipped;
      }
      const skippedText = skipped ? ` Пропущено: ${skipped} — в плане прибора уже есть ТО на это время или пять ТО за год.` : "";
      if (created) toast.success(`${formatRussianCount(created, TASK_FORMS)} — в «Запланированных».${skippedText}`);
      else toast.warning(`Новых задач ТО нет.${skippedText}`);
      onOpenChange(false);
    } catch (saveError) {
      const text = saveError instanceof Error ? saveError.message : "Не получилось создать задачи ТО";
      // Повтор безопасен: уже созданные ТО он пропустит.
      setError(created ? `${formatRussianCount(created, TASK_FORMS)} уже есть. Остальные не созданы: ${text}` : text);
    } finally {
      setSaving(false);
    }
  };

  return <DialogForm
    busy={saving}
    description="Инсталляция принята. Если ТО пока не нужны, нажмите «Отмена»: их можно добавить позже в карточке прибора, на вкладке «План ТО»."
    error={error}
    onOpenChange={onOpenChange}
    onSubmit={submit}
    open={open}
    submitDisabled={total === 0}
    submitLabel="Создать ТО"
    title="Создать плановые ТО?"
  >
    <label className="field-wide">Дата установки<DatePicker onChange={setStartDate} required value={startDate} /></label>
    <div className="installation-maintenance field-wide">
      {plan.map(({ device, raw, wrong, periods }) => <div className="installation-maintenance__device" key={device.id}>
        <span><strong>{equipmentOptionTitle(device)}</strong><small>S/N {device.serialNumber}</small></span>
        <label>Период ТО, месяцев<input inputMode="numeric" maxLength={2} onChange={(event) => setMonths((current) => ({ ...current, [device.id]: event.target.value }))} placeholder="Например, 6" value={raw} /></label>
        <p className={wrong ? "form-hint form-hint--warning" : "form-hint"}>{wrong
          ? "Целое число от 1 до 60"
          : periods.length
            ? `ТО: ${periods.map((period) => `${formatDisplayDate(period.periodFrom)} — ${formatDisplayDate(period.periodTo)}`).join("; ")}`
            : "У модели период не указан. Без него ТО этому прибору не создаются."}</p>
      </div>)}
    </div>
  </DialogForm>;
}
