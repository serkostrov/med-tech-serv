import { MAX_ANNUAL_MAINTENANCE_PERIODS } from "./domain/maintenance-plan.js";

/**
 * Плановые ТО после инсталляции (созвон с заказчиком 28.11.2026, 24:16–25:45): прибор
 * установили — координатор решает, создать ли ему ТО с периодом из документации модели.
 */
export const INSTALLATION_WORK_TYPE = "installation";
/** На каждое ТО отводим две недели, как в окне плана; срок потом меняют в задаче. */
export const MAINTENANCE_WINDOW_DAYS = 14;

export interface MaintenancePeriod { readonly periodFrom: string; readonly periodTo: string }
export interface ExistingPeriod extends MaintenancePeriod {
  readonly year: number;
  readonly status: string;
  readonly assignedEngineerId?: string | undefined;
  readonly comment?: string | undefined;
}

export function isInstallationTask(task: { readonly workTypeCode?: string | undefined; readonly extraWorkTypeCodes?: readonly string[] | undefined }): boolean {
  return [task.workTypeCode, ...(task.extraWorkTypeCodes ?? [])].includes(INSTALLATION_WORK_TYPE);
}

function shiftDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Тот же день через N месяцев; если такого дня нет (31 августа + 6), последний день месяца. */
export function addMonths(iso: string, months: number): string {
  const [year = 0, month = 1, day = 1] = iso.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

export function parseMaintenanceMonths(value: string): number | null {
  const months = Number(value.trim());
  return value.trim() && Number.isInteger(months) && months >= 1 && months <= 60 ? months : null;
}

/** Сроки ТО на год вперёд от установки; если период больше года — ближайшее ТО. В год не больше пяти. */
export function maintenancePeriodsAfter(installedOn: string, months: number): readonly MaintenancePeriod[] {
  const perYear = new Map<string, number>();
  const periods: MaintenancePeriod[] = [];
  for (let offset = months; offset <= Math.max(12, months); offset += months) {
    const periodFrom = addMonths(installedOn, offset);
    const year = periodFrom.slice(0, 4);
    const count = perYear.get(year) ?? 0;
    if (count >= MAX_ANNUAL_MAINTENANCE_PERIODS) continue;
    perYear.set(year, count + 1);
    periods.push({ periodFrom, periodTo: shiftDays(periodFrom, MAINTENANCE_WINDOW_DAYS) });
  }
  return periods;
}

/**
 * Год плана прибора вместе с новыми ТО. План сохраняется целиком, поэтому прежние периоды
 * остаются в списке как есть. Новое ТО, которое пересекается с прежним или не помещается
 * в пять за год, пропускаем.
 */
export function mergeMaintenanceYear(existing: readonly ExistingPeriod[], wanted: readonly MaintenancePeriod[]): {
  readonly periods: readonly (MaintenancePeriod & { readonly assignedEngineerId?: string; readonly comment?: string })[];
  readonly added: readonly MaintenancePeriod[];
  readonly skipped: readonly MaintenancePeriod[];
} {
  const added: MaintenancePeriod[] = [];
  const skipped: MaintenancePeriod[] = [];
  for (const period of wanted) {
    const busy = [...existing, ...added].some((item) => period.periodFrom <= item.periodTo && item.periodFrom <= period.periodTo);
    if (busy || existing.length + added.length >= MAX_ANNUAL_MAINTENANCE_PERIODS) skipped.push(period);
    else added.push(period);
  }
  return {
    periods: [
      ...existing.map((item) => ({
        periodFrom: item.periodFrom,
        periodTo: item.periodTo,
        ...(item.assignedEngineerId ? { assignedEngineerId: item.assignedEngineerId } : {}),
        ...(item.comment ? { comment: item.comment } : {})
      })),
      ...added
    ],
    added,
    skipped
  };
}
