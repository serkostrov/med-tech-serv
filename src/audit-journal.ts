import { BASE_ROLE_LABELS, BUILTIN_ROLE_LABELS, PERMISSION_LABELS } from "./domain/access.js";
import { TASK_STATUS_LABELS } from "./domain/task-status.js";

/**
 * Журналы: что показывать на экране «Журналы» и как это называть по-русски.
 *
 * Правило доступа живёт в базе: журнал изменений открывает правило строк audit_log,
 * журнал входов — функция login_journal, и то и другое по праву «Просмотр аудита»
 * (audit.read). Здесь то же правило словами, чтобы раздел не показывался тому,
 * кому база всё равно ничего не отдаст.
 */

/** Право, которое открывает оба журнала. */
export const JOURNAL_PERMISSION = "audit.read";

/** Видит ли сотрудник журналы. Инженеру, кладовщику и заказчику они не положены. */
export function canReadJournals(permissions: readonly string[] | undefined): boolean {
  return permissions?.includes(JOURNAL_PERMISSION) === true;
}

/** Что за событие: названия действий из audit_action_for_row и прямых вызовов журнала. */
const ACTION_LABELS: Readonly<Record<string, string>> = {
  created: "Создано",
  updated: "Изменено",
  deleted: "Удалено",
  status_changed: "Статус изменён",
  status_transition: "Переход статуса",
  task_closure_accepted: "Закрытие принято"
};

/** Объект события: контур сущности из audit_entity_type_for_table. */
const ENTITY_LABELS: Readonly<Record<string, string>> = {
  task: "Задача",
  equipment: "Прибор",
  invoice: "Счёт",
  warehouse: "Склад",
  integration: "Уведомления и обмен",
  reference: "Справочник",
  user: "Сотрудники и права",
  audit: "Журнал"
};

/** Где именно внутри объекта была правка: таблица из metadata события. */
const TABLE_LABELS: Readonly<Record<string, string>> = {
  tasks: "Карточка задачи",
  task_status_history: "История статусов задачи",
  task_assignments: "Назначения инженеров",
  task_closures: "Результат работ",
  task_parts: "Запчасти задачи",
  maintenance_plans: "План ТО",
  equipment: "Паспорт прибора",
  equipment_site_history: "История мест установки",
  equipment_payer_history: "История плательщиков",
  equipment_meter_readings: "Показания счётчика",
  equipment_history: "История прибора",
  invoices: "Счёт",
  invoice_items: "Позиции счёта",
  invoice_tasks: "Задачи счёта",
  invoice_adjustments: "Корректировки счёта",
  invoice_status_history: "История статусов счёта",
  parts: "Запчасти",
  part_aliases: "Названия запчастей",
  stock_lots: "Партии на складе",
  stock_reservations: "Резервы",
  stock_reservation_history: "История резервов",
  stock_movements: "Движения склада",
  contracts: "Договоры",
  contract_equipment: "Приборы договора",
  contract_parts: "Запчасти договора",
  price_list: "Прайс",
  quotes: "Коммерческие предложения",
  quote_items: "Позиции предложения",
  notifications: "Журнал уведомлений",
  notification_templates: "Шаблоны писем",
  notification_preferences: "Настройки уведомлений",
  mail_messages: "Входящая почта",
  integration_messages: "Обмен с внешними системами",
  integration_outbox: "Очередь обмена",
  users: "Сотрудники",
  access_roles: "Роли",
  access_role_permissions: "Права роли",
  permissions: "Права",
  role_permissions: "Права ролей",
  organizations: "Организации",
  sites: "Площадки",
  site_contacts: "Контакты площадок",
  payers: "Плательщики",
  manufacturers: "Производители",
  equipment_models: "Модели приборов",
  guarantee_categories: "Категории гарантии",
  equipment_statuses: "Статусы приборов",
  work_types: "Виды работ",
  task_statuses: "Статусы задач",
  task_status_transitions: "Переходы статусов",
  task_reasons: "Причины обращения",
  files: "Файлы"
};

/** Поля, которые чаще всего меняют: в журнале они должны читаться, а не угадываться. */
const FIELD_LABELS: Readonly<Record<string, string>> = {
  title: "Название",
  number: "Номер",
  status: "Статус",
  status_code: "Статус",
  priority: "Приоритет",
  notes: "Заметки",
  description: "Описание",
  work_description: "Что сделано",
  work_type_code: "Вид работ",
  work_modifier: "Гарантия",
  extra_work_type_codes: "Дополнительные виды работ",
  work_finished_at: "Работы закончены",
  work_completed: "Работы выполнены",
  call_reason: "Причина вызова",
  engineer_id: "Инженер",
  site_id: "Площадка",
  payer_id: "Плательщик",
  equipment_id: "Прибор",
  extra_equipment_ids: "Ещё приборы",
  task_id: "Задача",
  organization_id: "Организация",
  contact_id: "Контакт",
  initiator_contact_id: "Кто обратился",
  initiator_name: "Кто обратился",
  deadline_from: "Срок с",
  deadline_to: "Срок по",
  visit_date: "Дата выезда",
  call_date: "Дата вызова",
  closed_at: "Закрыта",
  serial_number: "Серийный номер",
  model_id: "Модель",
  manufacturer_id: "Производитель",
  current_site_id: "Место установки",
  current_payer_id: "Плательщик прибора",
  guarantee_category_id: "Категория гарантии",
  commissioned_at: "Введён в эксплуатацию",
  name: "Название",
  full_name: "Имя",
  email: "E-mail",
  phone: "Телефон",
  role: "Роль",
  access_role_key: "Роль доступа",
  is_active: "Включён",
  permission_code: "Право",
  role_key: "Роль",
  base_role: "Тип роли",
  // Поля сотрудника и роли, которые журнал доступа показывал кодами (стенд, 19.11).
  has_own_stock: "Свой склад",
  deactivated_at: "Отключён с",
  last_login_at: "Последний вход",
  manager_id: "Руководитель",
  key: "Код роли",
  valid_from: "Действует с",
  valid_to: "Действует по",
  include_guarantee_work: "Гарантия в счёт",
  is_builtin: "Встроенное значение",
  quantity: "Количество",
  condition: "Состояние",
  article_number: "Артикул",
  part_id: "Запчасть",
  reason: "Причина",
  correction_reason: "Причина корректировки",
  comment: "Комментарий",
  telegram_chat_id: "Номер чата Telegram",
  max_user_id: "Номер MAX",
  updated_by: "Кто изменил",
  created_by: "Кто создал",
  // Деньги в журнале есть только у счетов (0019) и только с правом на финансы.
  total_amount: "Сумма счёта",
  labor_amount: "Стоимость работ",
  parts_amount: "Стоимость запчастей",
  adjustment_amount: "Корректировка суммы",
  unit_price: "Цена за единицу",
  receipt_unit_price: "Цена прихода",
  invoice_id: "Счёт",
  item_type: "Тип строки",
  modifier: "Гарантия",
  excluded_from_total: "Не входит в сумму",
  line_total: "Сумма строки",
  subtotal: "Сумма позиций",
  issued_at: "Выставлен",
  transferred_at: "Передан в 1С",
  amount: "Сумма",
  closure_verified: "Закрытие принято",
  event_code: "Событие",
  channel: "Канал",
  recipient: "Кому",
  subject: "Тема",
  part_condition: "Состояние",
  closureVerified: "Закрытие принято",
  verificationComment: "Комментарий проверки"
};

/** Служебные поля снимка, которые на экране только мешают. */
const HIDDEN_FIELDS: readonly string[] = ["id", "created_at", "updated_at", "search_vector", "board_position"];

/**
 * Статусы в снимке лежат кодами. Коды повторяются у разных объектов и значат разное
 * («issued» у счёта — выставлен, у резерва — выдан), поэтому переводим их по объекту
 * события, а незнакомый код оставляем как есть.
 */
const STATUS_LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  task: TASK_STATUS_LABELS,
  invoice: { draft: "Черновик", issued: "Выставлен", transferred_to_1c: "Передан в 1С", cancelled: "Отменён" },
  integration: {
    queued: "В очереди", sending: "Отправка начата", sent: "Отправлено",
    delivered: "Доставлено", failed: "Ошибка", cancelled: "Отменено"
  },
  warehouse: {
    requested: "Заказан", created: "Создан", warehouse_notified: "Склад уведомлён", issued: "Выдан",
    installed: "Установлен", returned: "Возвращён", cancelled: "Отменён"
  }
};

const STATUS_FIELDS: readonly string[] = ["status", "status_code", "from_status", "to_status"];

export interface AuditJournalEvent {
  readonly id: number;
  readonly occurredAt: string;
  readonly actorType: string;
  readonly actorUserId?: string;
  readonly actorName?: string;
  readonly action: string;
  readonly outcome: string;
  readonly entityType: string;
  readonly entityId: string;
  readonly tableName?: string;
  readonly changedFields: readonly string[];
  readonly beforeData?: Readonly<Record<string, unknown>>;
  readonly afterData?: Readonly<Record<string, unknown>>;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly moneyHidden: boolean;
  readonly ipAddress?: string;
}

export interface AuditJournalPage {
  readonly items: readonly AuditJournalEvent[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
}

export interface LoginJournalEntry {
  readonly id: string;
  /** gotrue — запись службы входа, app — запись CRM о неудачной попытке. */
  readonly source: "gotrue" | "app";
  readonly occurredAt: string;
  readonly userId?: string;
  readonly userName?: string;
  readonly login?: string;
  readonly ipAddress?: string;
  readonly success: boolean;
  readonly failureReason?: string;
}

export interface LoginJournalPage {
  readonly items: readonly LoginJournalEntry[];
  readonly total: number;
  readonly limit: number;
  readonly offset: number;
  /** Нашёлся ли журнал службы входа: без него удачные входы показать негде. */
  readonly successSourceAvailable: boolean;
}

/** Действие события по-русски. Незнакомый код показываем как есть, а не «неизвестно». */
export function auditActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/**
 * Коды действий, чьё русское название похоже на строку поиска. В журнале лежат коды
 * (updated), а на экране написано «Изменено»: без этого поиск по тому, что человек
 * видит, не находил бы ничего.
 */
export function auditActionCodesForSearch(search: string): readonly string[] {
  const needle = search.trim().toLocaleLowerCase("ru-RU");
  // Одна-две буквы входят почти в каждое название: по ним нашёлся бы весь журнал,
  // и человек решил бы, что фильтр не сработал. Ищем действие от трёх знаков.
  if (needle.length < 3) return [];
  return Object.entries(ACTION_LABELS)
    .filter(([code, label]) => label.toLocaleLowerCase("ru-RU").includes(needle) || code.includes(needle))
    .map(([code]) => code);
}

/** Объект события по-русски. */
export function auditEntityLabel(entityType: string): string {
  return ENTITY_LABELS[entityType] ?? entityType;
}

/** Где была правка: по таблице события, иначе по объекту. */
export function auditPlaceLabel(event: Pick<AuditJournalEvent, "entityType" | "tableName">): string {
  const byTable = event.tableName ? TABLE_LABELS[event.tableName] : undefined;
  return byTable ?? auditEntityLabel(event.entityType);
}

/** Название поля по-русски; незнакомое поле показываем его собственным именем. */
export function auditFieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

/** Кто сделал: имя сотрудника, а без него — служба или обращение без входа. */
export function auditActorLabel(event: Pick<AuditJournalEvent, "actorName" | "actorType">): string {
  if (event.actorName) return event.actorName;
  if (event.actorType === "system") return "Система";
  if (event.actorType === "anonymous") return "Без входа";
  return "Сотрудник удалён из CRM";
}

/** Поля с деньгами: в журнале «125 000,00 ₽», а не «125000». */
const MONEY_FIELDS: readonly string[] = [
  "total_amount", "labor_amount", "parts_amount", "adjustment_amount", "unit_price", "amount",
  "subtotal", "line_total", "receipt_unit_price"
];

/** Коды, которые лежат в полях как есть, а читать их надо словами (аудит 17.11, № 74). */
const VALUE_LABELS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  priority: { urgent: "Срочная", planned: "Плановая" },
  part_condition: { G: "Г · гарантийная", N: "Н · новая", B: "Б · б/у" },
  condition: { G: "Г · гарантийная", N: "Н · новая", B: "Б · б/у" },
  work_modifier: { G: "Гарантийный случай", N: "Вина клиента" },
  modifier: { G: "Гарантийный случай", N: "Вина клиента" },
  channel: { email: "Почта", max: "MAX", telegram: "Telegram" },
  // Журнал доступа (0076): права и роли словами, как на странице роли.
  permission_code: PERMISSION_LABELS,
  role_key: BUILTIN_ROLE_LABELS,
  access_role_key: BUILTIN_ROLE_LABELS,
  base_role: BASE_ROLE_LABELS,
  role: BASE_ROLE_LABELS,
  item_type: { work: "Работа", part: "Запчасть" },
  event_code: {
    task_application_accepted: "Заявка принята", task_engineer_assigned: "Инженер назначен",
    task_engineer_accepted: "Инженер принял", task_work_completed: "Работы завершены",
    task_rework_requested: "Возврат на доработку", task_overdue: "Просрочка", task_maintenance_soon: "Скоро плановое ТО",
    stock_reservation_created: "Новый резерв запчастей", stock_reservation_ready: "Запчасти можно забрать"
  }
};

function moneyText(amount: number): string {
  const [rubles = "0", kopecks = "00"] = Math.abs(amount).toFixed(2).split(".");
  return `${amount < 0 ? "−" : ""}${rubles.replace(/\B(?=(\d{3})+(?!\d))/gu, "\u00a0")},${kopecks}\u00a0₽`;
}

/** «2026-11-18» → «18.11.2026», «2026-11-18T09:30:00+03:00» → «18.11.2026 09:30» по Москве. */
function dateText(value: string): string | undefined {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(value);
  if (day) return `${day[3]}.${day[2]}.${day[1]}`;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/u.test(value)) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  const parts = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Europe/Moscow", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("day")}.${part("month")}.${part("year")} ${part("hour")}:${part("minute")}`;
}

/** Значение поля в журнале одной строкой. Статусы показываем словами того объекта, у которого они стоят. */
export function auditValueText(value: unknown, field?: string, entityType?: string): string {
  if (value === null || value === undefined || value === "") return "не задано";
  if (typeof value === "boolean") return value ? "да" : "нет";
  const numeric = typeof value === "number" ? value : typeof value === "string" && /^-?\d+(?:\.\d+)?$/u.test(value) ? Number(value) : undefined;
  if (field && MONEY_FIELDS.includes(field) && numeric !== undefined) return moneyText(numeric);
  if (typeof value === "number") return String(value).replace(".", ",");
  if (typeof value === "string") {
    if (field && entityType && STATUS_FIELDS.includes(field)) {
      const label = STATUS_LABELS[entityType]?.[value];
      if (label) return label;
    }
    const known = field ? VALUE_LABELS[field]?.[value] : undefined;
    if (known) return known;
    const date = dateText(value);
    if (date) return date;
    return value.length > 200 ? `${value.slice(0, 200)}…` : value;
  }
  if (Array.isArray(value)) return value.length === 0 ? "не задано" : value.map((item) => auditValueText(item, field, entityType)).join(", ");
  return JSON.stringify(value);
}

/**
 * Что именно поменяли — номер или название из снимка записи. Внутренний код записи
 * («u-eng4», «n9», длинный идентификатор) человеку ничего не говорит, его не показываем.
 */
export function auditEntityTitle(event: Pick<AuditJournalEvent, "beforeData" | "afterData">): string {
  const snapshot = { ...(event.beforeData ?? {}), ...(event.afterData ?? {}) };
  for (const key of ["number", "full_name", "serial_number", "article_number", "name", "title"]) {
    const value = snapshot[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  // Права роли (0076): в строке только ключ роли — показываем её название.
  const roleKey = snapshot.role_key;
  if (typeof roleKey === "string" && roleKey.trim()) return `Роль «${BUILTIN_ROLE_LABELS[roleKey] ?? roleKey}»`;
  return "";
}

export interface AuditChangeLine {
  readonly field: string;
  readonly label: string;
  readonly before: string;
  readonly after: string;
}

/**
 * Как изменилось: по полям из changed_fields.
 *
 * Если списка полей нет, а снимка «до» тоже нет, это создание записи: показываем
 * весь снимок «после». А вот у правки пустой список полей значит «в видимых полях
 * не изменилось ничего» — так бывает, когда поменялось вырезанное поле (сумма,
 * цена, реквизиты). Показывать в таком случае весь снимок нельзя: получился бы
 * список из двух десятков полей, где «было» и «стало» совпадают.
 *
 * Служебные поля и поля, которых нет ни в одном снимке, не показываются:
 * денежные поля счёта могли быть вырезаны по праву смотрящего.
 */
export function auditChangeLines(
  event: Pick<AuditJournalEvent, "changedFields" | "beforeData" | "afterData"> & { readonly entityType?: string }
): readonly AuditChangeLine[] {
  const before = event.beforeData ?? {};
  const after = event.afterData ?? {};
  const fields = event.changedFields.length > 0
    ? event.changedFields
    : event.beforeData
      ? []
      : Object.keys(after);
  return fields
    .filter((field) => !HIDDEN_FIELDS.includes(field))
    .filter((field) => field in before || field in after)
    .map((field) => ({
      field,
      label: auditFieldLabel(field),
      before: auditValueText(before[field], field, event.entityType),
      after: auditValueText(after[field], field, event.entityType)
    }));
}

/** Сколько полей поменялось — для подписи в строке списка. */
export function auditChangeSummary(
  event: Pick<AuditJournalEvent, "changedFields" | "beforeData" | "afterData"> & { readonly entityType?: string }
): string {
  const lines = auditChangeLines(event);
  if (lines.length === 0) return "";
  const shown = lines.slice(0, 3).map((line) => line.label).join(", ");
  return lines.length > 3 ? `${shown} и ещё ${lines.length - 3}` : shown;
}

/** Причина отказа во входе по-русски. */
const LOGIN_FAILURE_LABELS: Readonly<Record<string, string>> = {
  invalid_credentials: "Неверный e-mail или пароль",
  email_not_confirmed: "E-mail не подтверждён",
  user_disabled: "Вход отключён",
  too_many_attempts: "Слишком много попыток",
  service_unavailable: "Служба входа недоступна",
  unknown: "Причина неизвестна"
};

export function loginFailureLabel(reason: string | undefined): string {
  if (!reason) return LOGIN_FAILURE_LABELS.unknown ?? "Причина неизвестна";
  return LOGIN_FAILURE_LABELS[reason] ?? reason;
}

/** Чем закончилось: вошёл или не вошёл и почему. */
export function loginOutcomeText(entry: Pick<LoginJournalEntry, "success" | "failureReason">): string {
  return entry.success ? "Вход выполнен" : loginFailureLabel(entry.failureReason);
}

/**
 * Кто входил.
 *
 * У удачного входа это запись службы входа: там сотрудник подтверждён, показываем имя.
 * У неудачной попытки подтверждать нечего: в журнале лежит набранный адрес, а набрать
 * чужой адрес может кто угодно. Поэтому у попытки первым идёт адрес, а имя сотрудника,
 * которому этот адрес принадлежит, — подписью (loginWhoHint).
 */
export function loginWhoText(entry: Pick<LoginJournalEntry, "userName" | "login" | "success">): string {
  if (entry.success) return entry.userName ?? entry.login ?? "Неизвестный вход";
  return entry.login ?? entry.userName ?? "Адрес не набран";
}

/** Подпись под «кто»: у входа — адрес, у попытки — чей это адрес, если он чей-то. */
export function loginWhoHint(entry: Pick<LoginJournalEntry, "userName" | "login" | "success">): string {
  if (entry.success) return entry.userName && entry.login ? entry.login : "";
  return entry.userName ? `адрес сотрудника: ${entry.userName}` : "";
}

/**
 * Причина отказа по ошибке входа: в журнал идёт короткий код, а не текст ошибки.
 * Пароль и то, что набрали в поле пароля, в журнал не передаётся вовсе.
 */
export function loginFailureReason(error: { readonly status?: number; readonly message?: string } | undefined): string {
  const status = error?.status;
  const message = (error?.message ?? "").toLowerCase();
  if (status === 429 || /rate limit|too many/u.test(message)) return "too_many_attempts";
  if (/not confirmed|confirm your email/u.test(message)) return "email_not_confirmed";
  if (/banned|disabled|deactivated/u.test(message)) return "user_disabled";
  if (/invalid login credentials|invalid credentials|неверный/u.test(message)) return "invalid_credentials";
  if (status === 400 || status === 401 || status === 403) return "invalid_credentials";
  if (status === undefined || status === 0 || status >= 500 || /failed to fetch|network/u.test(message)) return "service_unavailable";
  return "unknown";
}

/**
 * Журнал входов — только руководителю и администратору (18.11, миграция 0074). Журнал
 * изменений по-прежнему по праву «Просмотр аудита», его видит и координатор. База
 * проверяет то же самое (app_can_read_login_journal), экран лишь не показывает вкладку.
 */
export const LOGIN_JOURNAL_ROLES: readonly string[] = ["admin", "supervisor"];

export function canReadLoginJournal(baseRole: string | undefined | null): boolean {
  return Boolean(baseRole) && LOGIN_JOURNAL_ROLES.includes(baseRole as string);
}
