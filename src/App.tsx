import React, { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import type { BulkTaskCommandResponse, EngineerTaskListItem, EngineerTaskListResponse, EquipmentFileResponse, EquipmentHistoryEvent, EquipmentMeterReading, MailInboxRecord, NotificationJournalRecord, NotificationTemplateResponse, TaskMailMessage, TaskPartPosition } from "./types.js";
import {
  getDefaultView,
  getRoleNavigation,
  roleLabels,
  taskIdFromPathname,
  taskPathname,
  type AppRole,
  type NavigationId,
  type NavigationItem
} from "./navigation.js";
import { hasEquipmentSerialConflict } from "./equipment-passport.js";
import { formatMeterReading, meterReadingRefusal } from "./meter-reading.js";
import { canDeleteWorkTypes, canHideReferenceValue, duplicateModelRefusal, referenceEditPayload } from "./reference-edit.js";
import {
  formatEquipmentAssignmentChange,
  formatEquipmentAssignmentDate,
  formatRussianCount,
  localDateTimeInputValue,
  localDateTimeToIso,
  type EquipmentAssignmentKind,
  type NewEquipmentAssignmentChange
} from "./equipment-changes.js";
import { isSelectedReference, referenceAttributesSummary } from "./reference-display.js";
import {
  equipmentHistoryDescription,
  equipmentHistoryEventLabel,
  equipmentHistoryPartText,
  type ManualEquipmentHistoryDraft
} from "./equipment-history.js";
import {
  EMPTY_EQUIPMENT_REGISTRY_FILTERS,
  type EquipmentRegistryFilters
} from "./equipment-registry.js";
import {
  M2ApiError,
  m2Api,
  type ApiSessionUser,
  type AssignmentSuggestionRecord,
  type EquipmentApiRecord,
  type PartModelLink,
  type PartUsageRecord,
  type EquipmentCardResponse,
  type EquipmentPassportReferences,
  type InvoiceApiRecord,
  type ReferenceCatalogDescriptor,
  type ReferenceCatalogValue,
  type StockReservationRecord,
  type TaskCardResponse,
  type TaskApiRecord
} from "./m2-api.js";
import { WorkAct } from "./WorkAct.js";
import { buildWorkAct, type WorkActEquipmentRow, type WorkActWorkRow } from "./work-act.js";
import { ClosureReview, MIN_CLOSURE_PHOTOS } from "./ClosureReview.js";
import { ClampedText } from "./ClampedText.js";
import { ProfileDialog } from "./ProfileDialog.js";
import { EquipmentPlanTab, MaintenancePlanPage } from "./MaintenancePlan.js";
import { SitePage, type SitePageTab } from "./SitePage.js";
import { nameRepeats } from "./name-repeats.js";
import { attentionFilter, taskAttentionItems, type TaskAttentionCounts, type TaskAttentionKey } from "./task-attention.js";
import { EQUIPMENT_SPEND_PERIODS, equipmentSpendEmptyText, equipmentSpendLines, equipmentSpendRange, type EquipmentSpend, type EquipmentSpendPeriod } from "./equipment-spend.js";
import { assertNotFutureCompanyMoment, companyDateText, companyDateTimeText, companyDateTimeToIso, companyTime, companyToday, isFutureCompanyDate, taskCalendarDate, taskPeriodProblem } from "./task-dates.js";
import { clearClosureDraft, closureDraftChecked, closureDraftValue, closureDraftValues, readClosureDraft, saveClosureDraft } from "./closure-draft.js";
import { pendingAfterRetry, pendingUploadNames, pendingUploadsText, type PendingUpload } from "./upload-retry.js";
import { RegistryPagination, registryPageOffset, usePageSize } from "./RegistryPagination.js";
import { allRegistryRows, downloadWorkbook, equipmentRegistrySheets, registryExportNote, registryFileName, taskRegistrySheets } from "./registry-export.js";
import { FileDropField } from "./FileDropField.js";
import { FileGallery, fileSizeLabel } from "./FileGallery.js";
import { MAX_TASK_MAIL_REPLY, taskMailAttachmentFile, taskMailAttachmentProblem, taskMailAuthor, taskMailReplyAddress, taskMailReplySubject, taskMailReplyTemplates, taskMailReplyLost, taskMailReplyRefusal, taskMailReplyStatus } from "./task-mail.js";
import { tasksAvailableForInvoice } from "./invoice-tasks.js";
import { taskClientPlan, taskPayerIds } from "./task-client.js";
import { InstallationMaintenanceDialog } from "./InstallationMaintenanceDialog.js";
import { isInstallationTask } from "./installation-maintenance.js";
import { ClientDevicePicker, ClientSiteField } from "./ClientDevicePicker.js";
import { InvoiceCardPage } from "./InvoiceCardPage.js";
import {
  EngineersPage as OperationsEngineersPage,
  ReportsPage as OperationsReportsPage,
  WarehousePage as OperationsWarehousePage
} from "./OperationsPages.js";
import { ReservationsPage } from "./ReservationsPage.js";
import { EngineerPickupNote, ResultReservationChecks, TaskReservationsSection } from "./TaskReservations.js";
import { CompletedTasksToggle, isOpenTask } from "./TaskStageBoard.js";
import { TaskStockDocuments } from "./StockDocuments.js";
import { notificationTemplateProblem } from "./notification-journal.js";
import { installedReservationNumbers } from "./reservations.js";
import { TaskBoard, type BoardPosition } from "./TaskBoard.js";
import { CustomerReferencesPage } from "./CustomerReferencesPage.js";
import { PricePage } from "./PricePage.js";
import { QuotesPage } from "./QuotesPage.js";
import { InitiatorRequests } from "./InitiatorPage.js";
import { ImportPage } from "./ImportPage.js";
import { JournalsPage } from "./JournalsPage.js";
import { EquipmentTreePage } from "./EquipmentTreePage.js";
import { EquipmentFolderPicker } from "./EquipmentFolderPicker.js";
import { preselectedEngineerId } from "./engineer-competencies.js";
import { rankAssignmentCandidates } from "./engineer-calendar.js";
import { EngineerPicker, EngineerSelectField } from "./EngineerPicker.js";
import { MultiSelect, WorkTypesPicker } from "./MultiSelect.js";
import { filterValues, joinFilterValues } from "./filter-values.js";
import { MAIL_BOXES, mailReceivedParts, type MailBox } from "./mail-boxes.js";
import { EntityLink, EntityNavProvider, type EngineerPageTab, type EntityNavigation, type EntityTarget, type EquipmentCardTab } from "./entity-links.js";
import { PartsMultiPicker, type SelectedTaskPart } from "./PartsMultiPicker.js";
import { AccessAdminPage } from "./AccessAdminPage.js";
import type { PayerOption, SiteOption } from "./customer-selection.js";
import { sitePeople } from "./site-people.js";
import {
  AutoTextarea,
  Button,
  IconButton,
  CardHeader,
  ConfirmationDialog,
  DataTableShell,
  DatePicker,
  DateTimePicker,
  Dialog,
  DialogForm,
  EntityDetailHeader,
  EntityDetailToolbar,
  Field,
  FilterBar,
  Icon,
  Input,
  MetricCard,
  PageTabs,
  ViewSwitch,
  PageIntro,
  ResourceState,
  RowMenu,
  StatusBadge,
  type StatusTone,
  Select,
  toast
} from "./ui.js";
import { formatDisplayDate, parseDisplayTime, todayIsoDate } from "./date-format.js";
import { drillPeriodText, type TaskDrillDown } from "./task-drilldown.js";
import { StatusBoard, localStatusPage, type StatusBoardColumn } from "./StatusBoard.js";
import { EngineerCalendar } from "./EngineerCalendar.js";
import { TASK_STATUS_LABELS, TASK_STATUS_TONES } from "./domain/task-status.js";
import { toTechnicalCode } from "./slug.js";
import { AppShell } from "./components/app-shell.js";
import { Skeleton } from "./components/ui/skeleton.js";

/**
 * Этапы, на которых склад по задаче больше не меняется: база не принимает ни новый резерв
 * (app_task_accepts_reservations), ни отметки об установке (0028), в том числе у координатора.
 */
const TERMINAL_MARK_STATUSES: readonly string[] = ["under_review", "closed", "cancelled"];

const FILE_KIND_LABELS: Readonly<Record<string, string>> = {
  act: "Фото акта",
  photo: "Фото",
  video: "Видео",
  document: "Документ",
  mail_attachment: "Из письма клиента"
};

function taskStatusTone(status: string): StatusTone {
  return TASK_STATUS_TONES[status] ?? "warning";
}

function formatTaskDate(value: string | undefined, withTime = false): string {
  if (!value) return "Не указано";
  return formatDisplayDate(value, withTime) || value;
}

function formatTaskDateRange(from: string | undefined, to: string | undefined, withTime = false): string {
  if (!from && !to) return "Не указано";
  return `${formatTaskDate(from, withTime)} — ${formatTaskDate(to, withTime)}`;
}


function taskJournalDescription(event: TaskCardResponse["journal"][number]): string {
  if (event.description) return event.description;
  if (event.action === "created") return "Задача создана";
  if (event.action === "assigned") return "Назначен инженер";
  if (event.toStatus) {
    return `${TASK_STATUS_LABELS[event.fromStatus ?? ""] ?? "—"} → ${TASK_STATUS_LABELS[event.toStatus] ?? "—"}`;
  }
  return "Изменены данные задачи";
}

// Событие журнала простыми словами: что произошло с задачей.
function journalTitle(event: TaskCardResponse["journal"][number]): string {
  const from = event.fromStatus;
  const to = event.toStatus;
  if (!to) return taskJournalDescription(event);
  if (!from) return "Задача создана";
  if (to === "assigned") return from === "assigned" ? "Сменён инженер" : "Назначен инженер";
  if (to === "in_progress") return from === "under_review" ? "Возвращена на доработку" : "Принята в работу";
  if (to === "under_review") return "Передана на проверку";
  if (to === "closed") return "Проверена и закрыта";
  if (to === "cancelled") return "Отменена";
  if (to === "new") return from === "planned" ? "Отмечена как новая" : "Задача создана";
  // Без «Этап: » — так название совпадает с бейджем, и бейдж рядом не печатается (см. TaskHistory).
  return TASK_STATUS_LABELS[to] ?? to;
}

/** История задачи лентой по дням: что произошло, кто и когда, комментарий отдельно. */
function TaskHistory({ journal }: { readonly journal: TaskCardResponse["journal"] }) {
  if (journal.length === 0) return <div className="task-section__empty"><p>Записей пока нет.</p></div>;
  const days = new Map<string, TaskCardResponse["journal"][number][]>();
  for (const event of journal) {
    const day = formatTaskDate(event.occurredAt);
    days.set(day, [...(days.get(day) ?? []), event]);
  }
  return <div className="task-history">
    {[...days.entries()].map(([day, events]) => <section className="task-history__day" key={day}>
      <h4>{day}</h4>
      <ol>
        {events.map((event) => {
          const title = journalTitle(event);
          // Бейдж только если он добавляет этап, которого нет в названии события: «Отменена»
          // и подобные названия сами равны ярлыку этапа, и бейдж повторял бы их слово в слово.
          const badge = event.toStatus && title !== (TASK_STATUS_LABELS[event.toStatus] ?? event.toStatus) ? event.toStatus : undefined;
          return <li className="task-history__item" key={event.id}>
            <span aria-hidden="true" className={`task-history__dot task-history__dot--${event.toStatus ? taskStatusTone(event.toStatus) : "neutral"}`} />
            <div className="task-history__body">
              <div className="task-history__line">
                <strong>{title}</strong>
                {badge ? <StatusBadge tone={taskStatusTone(badge)}>{TASK_STATUS_LABELS[badge] ?? badge}</StatusBadge> : null}
                <time dateTime={event.occurredAt}>{new Date(event.occurredAt).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</time>
              </div>
              <span className="task-history__actor">{event.actorName ?? "Система"}</span>
              {event.comment ? <p className="task-history__comment">{event.comment}</p> : null}
            </div>
          </li>;
        })}
      </ol>
    </section>)}
  </div>;
}

function TaskTable({ tasks, equipment, engineers, onOpen, selectedTaskIds, onToggle, onToggleAll, filtered = false }: {
  readonly tasks: readonly TaskApiRecord[];
  readonly equipment: readonly EquipmentApiRecord[];
  readonly engineers: readonly { readonly id: string; readonly fullName: string }[];
  readonly onOpen: (id: string) => void;
  readonly selectedTaskIds: ReadonlySet<string>;
  readonly onToggle: (id: string, selected: boolean) => void;
  readonly onToggleAll: (selected: boolean) => void;
  readonly filtered?: boolean;
}) {
  const allSelected = tasks.length > 0 && tasks.every((task) => selectedTaskIds.has(task.id));
  return (
    <div className="table-scroll table-cards table-cards--880">
      <table className="data-table">
        <thead>
          <tr>
            <th className="task-select-cell" scope="col"><input aria-label="Выбрать все задачи на странице" checked={allSelected} onChange={(event) => onToggleAll(event.target.checked)} type="checkbox" /></th>
            <th scope="col">№ задачи</th>
            <th scope="col">Задача</th>
            <th scope="col">Площадка</th>
            <th scope="col">Прибор</th>
            <th scope="col">Срок</th>
            <th scope="col">Инженер</th>
            <th scope="col">Статус</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => {
            const device = equipment.find((item) => item.id === task.equipmentId);
            return (
            <tr className="task-registry-row" key={task.id} onClick={() => onOpen(task.id)}>
              <td className="task-select-cell" onClick={(event) => event.stopPropagation()}><input aria-label={`Выбрать задачу ${task.number}`} checked={selectedTaskIds.has(task.id)} onChange={(event) => onToggle(task.id, event.target.checked)} type="checkbox" /></td>
              {/* Жирным только название задачи: по нему ищут глазами. Номер и так выделен
                  цветом ссылки, остальные колонки идут обычным начертанием. */}
              <td data-label="№ задачи"><button className="text-button" onClick={(event) => { event.stopPropagation(); onOpen(task.id); }} type="button">{task.number}</button></td>
              <td className="cell-wide" data-label="Задача"><strong>{task.title}</strong></td>
              <td data-label="Площадка">{task.customer?.siteName ? <EntityLink target={task.siteId ? { kind: "site", id: task.siteId } : undefined}>{task.customer.siteName}</EntityLink> : "Не выбрана"}</td>
              <td data-label="Прибор">{task.equipmentId ? <EntityLink target={{ kind: "equipment", id: task.equipmentId }}>{task.equipmentLabel ? `${task.equipmentLabel.model ?? "Прибор"} · S/N ${task.equipmentLabel.serialNumber}` : device ? `${device.model} · S/N ${device.serialNumber}` : "Прибор"}</EntityLink> : "Не выбран"}{task.extraEquipmentIds?.length ? <small className="task-extra-equipment-count"> + ещё {task.extraEquipmentIds.length}</small> : null}</td>
              <td data-label="Срок">{formatTaskDate(task.periodTo)}{task.priority === "urgent" ? <span className="task-registry-row__flag">срочно</span> : null}{task.workModifier === "G" ? <span className="task-registry-row__flag task-registry-row__flag--guarantee">гарантия</span> : null}{task.isOverdue ? <span className="task-registry-row__flag">просрочена</span> : null}</td>
              <td data-label="Инженер">{task.engineerId ? <EntityLink target={{ kind: "engineer", id: task.engineerId }}>{task.engineerName ?? engineers.find((engineer) => engineer.id === task.engineerId)?.fullName ?? "Инженер"}</EntityLink> : "Не назначен"}</td>
              <td data-label="Статус"><StatusBadge tone={taskStatusTone(task.status)}>{TASK_STATUS_LABELS[task.status] ?? "Статус"}</StatusBadge></td>
            </tr>
          );})}
          {tasks.length === 0 ? <tr><td colSpan={8}><ResourceState description={filtered ? "Измените условия или сбросьте фильтры." : "Создайте заявку — она появится в списке и на доске."} status={filtered ? "filtered-empty" : "empty"} title={filtered ? "Задач по этим условиям нет" : "Задач пока нет"} /></td></tr> : null}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Ещё приборы в задаче (0077, Сергей 28.11: «можно ли в задачу включить несколько приборов»).
 * Основной прибор задаёт площадку и плательщика; здесь — остальные приборы того же обращения.
 */
function ExtraEquipmentPicker({ mainId, selected, onChange, adding, onAdding }: {
  readonly mainId: string;
  readonly selected: readonly EquipmentApiRecord[];
  readonly onChange: (devices: readonly EquipmentApiRecord[]) => void;
  readonly adding: boolean;
  readonly onAdding: (adding: boolean) => void;
}) {
  // Храним сами приборы, а не только номера: поиск подгружает полный список сам,
  // а форме и окну нужно показать выбранное без второго запроса.
  const chosen = selected.filter((device) => device.id !== mainId);
  return <div className="equipment-picker equipment-picker--extra field-wide">
    <span className="equipment-picker__label">Ещё приборы{chosen.length ? ` · ${chosen.length}` : ""}</span>
    {chosen.map((device) => <div className="equipment-picker__selected" key={device.id}>
      <p className="equipment-picker__result">
        <strong>{device.manufacturer} {device.model}</strong>
        <span>S/N {device.serialNumber} · {device.site ?? "площадка не указана"}</span>
      </p>
      <Button onClick={() => onChange(selected.filter((item) => item.id !== device.id))} type="button" variant="secondary">Убрать</Button>
    </div>)}
    {adding ? <>
      <EquipmentFolderPicker allowCreate={false} equipment={[]} exclude={[mainId, ...selected.map((device) => device.id)]} onSelect={(device) => { onChange([...selected.filter((item) => item.id !== device.id), device]); onAdding(false); }} />
      <div><Button onClick={() => onAdding(false)} type="button" variant="secondary">Не добавлять</Button></div>
    </> : <p className="equipment-picker__hint">{chosen.length ? "Счётчик, план ТО и плательщик — по основному прибору." : "Если в обращении несколько приборов, добавьте остальные."} <button className="text-button" onClick={() => onAdding(true)} type="button">+ Добавить прибор</button></p>}
  </div>;
}

function TaskCreationForm({ open, equipment, sites, workTypes, engineers = [], canAssignEngineer = false, initialTitle = "", initialWorkTypeCode, initialComment = "", initialEquipment, mail, onOpenChange, onCreated, onEquipmentAttached }: {
  readonly open: boolean;
  /** Инженеры для необязательного назначения сразу при создании. */
  readonly engineers?: readonly { readonly id: string; readonly fullName: string }[];
  /** Назначать инженера при создании может только роль с правом назначения. */
  readonly canAssignEngineer?: boolean;
  readonly initialComment?: string;
  /** Прибор, найденный по S/N из письма: подставляется сразу, его можно сменить. */
  readonly initialEquipment?: EquipmentApiRecord;
  /** Письмо, из которого создаётся задача: показываем его текст рядом с формой. */
  readonly mail?: MailInboxRecord;
  readonly equipment: readonly EquipmentApiRecord[];
  readonly sites: readonly SiteOption[];
  readonly workTypes: readonly ReferenceCatalogValue[];
  readonly initialTitle?: string;
  readonly initialWorkTypeCode?: string;
  readonly onOpenChange: (open: boolean) => void;
  readonly onCreated: (task: TaskApiRecord) => Promise<void>;
  readonly onEquipmentAttached?: (device: EquipmentApiRecord) => void;
}) {
  const activeWorkTypes = workTypes.filter((item) => item.isActive);
  // Вид работ не подставляем сами (18.11: «стоит „Диагностика“, хотя я ничего не выбирал»):
  // заранее выбран только тот, что распознан из письма.
  const defaultWorkType = initialWorkTypeCode || "";
  const [equipmentId, setEquipmentId] = useState("");
  const [workTypeCode, setWorkTypeCode] = useState(defaultWorkType);
  const [extraWorkTypes, setExtraWorkTypes] = useState<readonly string[]>([]);
  // На экране виды работ равны; первый выбранный база хранит как вид работ задачи.
  const selectedWorkTypes = workTypeCode ? [workTypeCode, ...extraWorkTypes.filter((code) => code !== workTypeCode)] : extraWorkTypes;
  const changeWorkTypes = (next: readonly string[]) => { setWorkTypeCode(next[0] ?? ""); setExtraWorkTypes(next.slice(1)); };
  const [priority, setPriority] = useState<"planned" | "urgent">("planned");
  const [initiatorContactId, setInitiatorContactId] = useState("");
  const [siteContactId, setSiteContactId] = useState("");
  // Клиент меняет только задачу; прибор переносится при создании и только с этой отметкой (созвон 28.11).
  const [deviceMoved, setDeviceMoved] = useState(false);
  // Плательщик, выбранный руками; пусто — подставленный по прибору или клиенту.
  const [payerChoice, setPayerChoice] = useState("");
  // С чего начать: с прибора или с клиента и нескольких его приборов (созвон 28.11).
  const [startFrom, setStartFrom] = useState<"device" | "client">("device");
  const [clientSiteId, setClientSiteId] = useState("");
  // Сроки по умолчанию: вызов сегодня, срочная до завтра, плановая за неделю. Их можно поменять.
  const plusDays = (days: number) => { const date = new Date(); date.setDate(date.getDate() + days); return todayIsoDate(date); };
  const [callDate, setCallDate] = useState(() => todayIsoDate());
  const [periodFrom, setPeriodFrom] = useState(() => todayIsoDate());
  const [periodTo, setPeriodTo] = useState(() => plusDays(7));
  const [periodTouched, setPeriodTouched] = useState(false);
  const [partsOpen, setPartsOpen] = useState(false);
  const [engineerId, setEngineerId] = useState("");
  const [selectedParts, setSelectedParts] = useState<readonly SelectedTaskPart[]>([]);
  const [partsWarranty, setPartsWarranty] = useState(false);
  const [partsForSale, setPartsForSale] = useState(false);
  const [pickingEquipment, setPickingEquipment] = useState(true);
  // Ещё приборы в том же обращении (Сергей, 28.11): основной выбирают первым, от него
  // площадка и плательщик; остальные только перечисляются в задаче.
  const [extraEquipment, setExtraEquipment] = useState<readonly EquipmentApiRecord[]>([]);
  const [addingExtraEquipment, setAddingExtraEquipment] = useState(false);
  const [createdEquipment, setCreatedEquipment] = useState<EquipmentApiRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const equipmentOptions = useMemo(() => {
    if (!createdEquipment) return equipment;
    const index = equipment.findIndex((item) => item.id === createdEquipment.id);
    if (index < 0) return [...equipment, createdEquipment];
    return equipment.map((item, i) => (i === index ? createdEquipment : item));
  }, [equipment, createdEquipment]);
  const selectedEquipment = equipmentOptions.find((item) => item.id === equipmentId) ?? (
    createdEquipment?.id === equipmentId ? createdEquipment : undefined
  );
  const contactChoices = useMemo(() => {
    const choices: {
      readonly contactId: string;
      readonly siteId: string;
      readonly siteName: string;
      readonly payerId?: string;
      readonly fullName: string;
      readonly isPrimary: boolean;
    }[] = [];
    for (const site of sites.filter((item) => item.isActive)) {
      for (const person of sitePeople(site)) {
        if (!person.isActive || !person.contactId) continue;
        choices.push({
          contactId: person.contactId,
          siteId: site.id,
          siteName: site.name,
          ...(person.payerId ? { payerId: person.payerId } : {}),
          fullName: person.fullName,
          isPrimary: person.isPrimary
        });
      }
    }
    return choices;
  }, [sites]);
  const showSiteInContactLabel = useMemo(
    () => new Set(contactChoices.map((item) => item.siteId)).size > 1,
    [contactChoices]
  );

  useEffect(() => {
    if (!open) return;
    setWorkTypeCode(defaultWorkType);
  }, [defaultWorkType, open]);

  useEffect(() => {
    if (!open) return;
    setPickingEquipment(!equipmentId);
  }, [open, equipmentId]);

  useEffect(() => {
    if (!open || !initialEquipment) return;
    rememberEquipment(initialEquipment);
    // Только при открытии формы с этим прибором; смена прибора дальше — за координатором.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialEquipment?.id]);

  useEffect(() => {
    if (open) return;
    setCallDate(todayIsoDate()); setPeriodFrom(todayIsoDate()); setPeriodTo(plusDays(7)); setPeriodTouched(false); setPartsOpen(false);
    setPriority("planned");
    setEngineerId("");
    setSelectedParts([]);
    setPartsWarranty(false);
    setPartsForSale(false);
    setCreatedEquipment(null);
    setEquipmentId("");
    setExtraEquipment([]);
    setAddingExtraEquipment(false);
    setInitiatorContactId("");
    setSiteContactId("");
    setDeviceMoved(false);
    setPayerChoice("");
    setStartFrom("device");
    setClientSiteId("");
    setPickingEquipment(true);
  }, [open]);

  const applyEquipment = (device: EquipmentApiRecord | undefined) => {
    setEquipmentId(device?.id ?? "");
    setDeviceMoved(false);
    setPayerChoice("");
    const primary = device?.siteId
      ? contactChoices.find((item) => item.siteId === device.siteId && item.isPrimary)
        ?? contactChoices.find((item) => item.siteId === device.siteId)
      : undefined;
    setInitiatorContactId("");
    setSiteContactId(primary?.contactId ?? "");
  };

  const rememberEquipment = (device: EquipmentApiRecord) => {
    setCreatedEquipment(device);
    setEquipmentId(device.id);
    setPickingEquipment(false);
    setDeviceMoved(false);
    setPayerChoice("");
    const primary = device.siteId
      ? contactChoices.find((item) => item.siteId === device.siteId && item.isPrimary)
        ?? contactChoices.find((item) => item.siteId === device.siteId)
      : undefined;
    setInitiatorContactId("");
    setSiteContactId(primary?.contactId ?? "");
    onEquipmentAttached?.(device);
  };

  const selectEquipment = (device: EquipmentApiRecord) => {
    rememberEquipment(device);
  };

  const changeEquipment = () => {
    applyEquipment(undefined);
    setPickingEquipment(true);
  };

  const contactById = (contactId: string) => contactChoices.find((item) => item.contactId === contactId);
  const clientContact = contactById(siteContactId);
  // По клиенту площадка известна сразу, даже если людей на ней ещё не завели.
  const clientSite = sites.find((item) => item.id === (startFrom === "client" ? clientSiteId : clientContact?.siteId));
  const clientPlan = taskClientPlan({
    device: selectedEquipment ?? {},
    ...(clientSite ? { client: {
      siteId: clientSite.id,
      siteName: clientSite.name,
      payerId: clientContact?.payerId ?? clientSite.payers.find((item) => item.isActive)?.id
    } } : {}),
    payerId: payerChoice,
    deviceMoved
  });
  const payerOptions = useMemo(() => {
    const names = new Map<string, string>();
    for (const site of sites) for (const payer of site.payers) if (payer.isActive) names.set(payer.id, payer.name);
    // Плательщик прибора виден всегда, даже если он не привязан ни к одной площадке.
    if (selectedEquipment?.payerId && selectedEquipment.payer) names.set(selectedEquipment.payerId, selectedEquipment.payer);
    return [...names].map(([id, name]) => ({ id, name })).sort((left, right) => left.name.localeCompare(right.name, "ru"));
  }, [sites, selectedEquipment?.payerId, selectedEquipment?.payer]);

  // Все приборы задачи по порядку: первый — основной.
  const taskDevices = selectedEquipment ? [selectedEquipment, ...extraEquipment.filter((device) => device.id !== selectedEquipment.id)] : [];
  const changeClientDevices = (devices: readonly EquipmentApiRecord[]) => {
    const [main, ...rest] = devices;
    setCreatedEquipment(main ?? null);
    setEquipmentId(main?.id ?? "");
    setExtraEquipment(rest);
    setPickingEquipment(!main);
    setPayerChoice("");
  };
  const selectClientSite = (siteId: string) => {
    changeClientDevices([]);
    setClientSiteId(siteId);
    setInitiatorContactId("");
    setSiteContactId((contactChoices.find((item) => item.siteId === siteId && item.isPrimary) ?? contactChoices.find((item) => item.siteId === siteId))?.contactId ?? "");
  };
  const changeStart = (next: "device" | "client") => {
    if (next === startFrom) return;
    setStartFrom(next);
    // Если прибор уже выбран, при переходе к клиенту оставляем его площадку.
    const siteId = next === "client" ? selectedEquipment?.siteId ?? "" : "";
    setAddingExtraEquipment(false);
    setDeviceMoved(false);
    selectClientSite(siteId);
  };

  const selectClient = (contactId: string) => {
    const choice = contactById(contactId);
    setSiteContactId(choice?.contactId ?? "");
    setDeviceMoved(false);
    setPayerChoice("");
    // «Кто обратился» — с той же площадки, что и клиент.
    if (initiatorContactId && choice && contactById(initiatorContactId)?.siteId !== choice.siteId) setInitiatorContactId("");
  };

  const selectInitiator = (contactId: string) => {
    const choice = contactById(contactId);
    if (!choice) { setInitiatorContactId(""); return; }
    if (clientContact && clientContact.siteId !== choice.siteId) {
      toast.warning("Тот, кто обратился, должен быть с той же площадки, что и клиент");
      return;
    }
    if (!clientContact) selectClient(choice.contactId);
    setInitiatorContactId(choice.contactId);
  };

  const fail = (message: string) => {
    toast.warning(message);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const title = String(data.get("title") ?? "").trim();
    if (!title) return fail("Укажите название задачи");
    if (startFrom === "client" && !clientSiteId) return fail("Выберите площадку клиента");
    if (startFrom === "client" && !selectedEquipment) return fail("Отметьте хотя бы один прибор клиента");
    if (!selectedEquipment) {
      // Открываем список приборов сразу, чтобы было понятно, где выбирать.
      document.querySelector<HTMLInputElement>("input[aria-label=\"Поиск прибора\"]")?.focus();
      return fail("Выберите прибор: нажмите на поле «Прибор» и выберите его из списка");
    }
    if (!clientPlan.siteId) return fail("Выберите клиента: у прибора не указана площадка");
    if (!clientPlan.payerId) return fail("Выберите плательщика: у прибора и клиента он не указан");
    const payerReason = clientPlan.autoReason ?? (clientPlan.needsReason ? String(data.get("payerOverrideReason") ?? "").trim() : "");
    if (clientPlan.needsReason && !payerReason) return fail("Укажите, почему другой плательщик");
    const periodProblem = taskPeriodProblem({ periodFrom, periodTo, ...(callDate ? { callDate } : {}) });
    if (periodProblem) return fail(periodProblem);
    if (callDate && isFutureCompanyDate(callDate)) return fail("Дата вызова не может быть из будущего: заявка не могла поступить позже сегодняшнего дня");
    if (!workTypeCode) return fail("Выберите вид работ");
    const comment = String(data.get("comment") ?? "").trim();
    const workModifier = String(data.get("workModifier") ?? "");
    setBusy(true);
    try {
      // Прибор меняем только сейчас: с отметкой «Прибор переехал» или если у него ещё нет площадки либо плательщика.
      // Изменённый прибор сразу запоминаем: если задача не создастся, повтор не перенесёт его второй раз.
      const happenedAt = localDateTimeToIso(localDateTimeInputValue());
      const changeDevice = async (kind: "site_change" | "payer_change", targetId: string | undefined, comment: string) => {
        if (!targetId) return;
        const changed = await m2Api.changeEquipmentAssignment(selectedEquipment.id, kind, { targetId, occurredAt: happenedAt, comment });
        setCreatedEquipment(changed);
        onEquipmentAttached?.(changed);
      };
      await changeDevice("site_change", clientPlan.deviceSiteId, clientPlan.otherSite ? "Прибор переехал: отмечено при создании задачи" : "Площадка указана при создании задачи");
      await changeDevice("payer_change", clientPlan.devicePayerId, clientPlan.otherSite ? "Прибор переехал: отмечено при создании задачи" : "Плательщик указан при создании задачи");
      const task = await m2Api.createTask({
        title,
        workTypeCode,
        priority,
        ...(workModifier === "G" || workModifier === "N" ? { workModifier } : {}),
        ...(extraWorkTypes.filter((code) => code !== workTypeCode).length
          ? { extraWorkTypeCodes: extraWorkTypes.filter((code) => code !== workTypeCode) }
          : {}),
        equipmentId: selectedEquipment.id,
        ...(extraEquipment.some((device) => device.id !== selectedEquipment.id)
          ? { extraEquipmentIds: extraEquipment.filter((device) => device.id !== selectedEquipment.id).map((device) => device.id) }
          : {}),
        siteId: clientPlan.siteId,
        payerId: clientPlan.payerId,
        ...(payerReason ? { payerOverrideReason: payerReason } : {}),
        ...(initiatorContactId ? { initiatorContactId } : {}),
        ...(siteContactId ? { siteContactId } : {}),
        periodFrom: taskCalendarDate(periodFrom),
        periodTo: taskCalendarDate(periodTo),
        ...(callDate ? { callDate: taskCalendarDate(callDate) } : {}),
        ...(comment ? { callReason: comment } : {})
      });
      let created = task;
      if (engineerId) {
        try { created = await m2Api.assignTask(task.id, engineerId); }
        catch (assignError) { toast.warning(`Задача создана, но инженер не назначен: ${assignError instanceof Error ? assignError.message : "ошибка"}. Назначьте в карточке.`); }
      }
      if (selectedParts.length > 0) {
        // Задача уже создана: ошибка запчастей не должна выглядеть как «не создана», иначе повтор создаст дубль.
        await m2Api.replaceTaskParts(task.id, selectedParts.map((part) => ({
          articleNumber: part.articleNumber,
          name: part.name,
          quantity: part.quantity,
          condition: partsWarranty ? "G" : "N",
          ...(partsForSale ? { forSale: true } : {})
        }))).catch((partsError: unknown) => toast.warning(`Задача ${task.number} создана, но запчасти не сохранились: ${partsError instanceof Error ? partsError.message : "ошибка"}. Добавьте их в карточке.`));
      }
      await onCreated(created);
    } catch (createError) {
      toast.error(createError instanceof Error ? createError.message : "Не получилось создать задачу");
    } finally {
      setBusy(false);
    }
  };

  const clientReady = startFrom === "client" ? Boolean(clientSiteId) : Boolean(selectedEquipment);
  const shownContacts = startFrom === "client" ? contactChoices.filter((item) => item.siteId === clientSiteId) : contactChoices;
  const contactPlaceholder = !clientReady
    ? startFrom === "client" ? "Сначала выберите площадку" : "Сначала выберите прибор"
    : shownContacts.length === 0
      ? startFrom === "client" ? "На площадке нет людей" : "Нет людей в справочнике «Клиенты»"
      : "Не выбран";
  // Список людей меняется вместе с площадкой: без пересоздания поле сбрасывает подставленного человека.
  const contactsKey = startFrom === "client" ? `site-${clientSiteId}` : "device";
  const devicePayers = new Set(taskDevices.map((device) => device.payerId).filter(Boolean));

  // Сначала люди с площадки прибора. Человек с другой площадки меняет только задачу (созвон 28.11).
  const orderedContacts = [...shownContacts].sort((left, right) => Number(left.siteId !== selectedEquipment?.siteId) - Number(right.siteId !== selectedEquipment?.siteId));
  const contactLabel = (person: (typeof contactChoices)[number]) => {
    if (startFrom === "client") return person.fullName;
    const base = showSiteInContactLabel ? `${person.fullName} · ${person.siteName}` : person.fullName;
    return selectedEquipment?.siteId && person.siteId !== selectedEquipment.siteId ? `${base} (другая площадка)` : base;
  };

  const changePriority = (urgent: boolean) => {
    setPriority(urgent ? "urgent" : "planned");
    // Пока срок не меняли руками, подстраиваем его под срочность.
    if (!periodTouched) { setPeriodFrom(todayIsoDate()); setPeriodTo(plusDays(urgent ? 1 : 7)); }
  };

  const deviceFields = <>
      <div className="equipment-picker field-wide">
        <span className="equipment-picker__label">Прибор *</span>
        {selectedEquipment && !pickingEquipment ? (
          <div className="equipment-picker__selected">
            <p className="equipment-picker__result">
              <strong>{selectedEquipment.manufacturer} {selectedEquipment.model}</strong>
              <span>S/N {selectedEquipment.serialNumber} · {selectedEquipment.site ?? "площадка не указана"} · {selectedEquipment.payer ?? "плательщик не указан"}</span>
            </p>
            <Button onClick={changeEquipment} type="button" variant="secondary">Сменить</Button>
          </div>
        ) : (
          <EquipmentFolderPicker equipment={equipmentOptions} onSelect={selectEquipment} />
        )}
      </div>
      {selectedEquipment && !pickingEquipment ? <ExtraEquipmentPicker
        adding={addingExtraEquipment}
        mainId={selectedEquipment.id}
        onAdding={setAddingExtraEquipment}
        onChange={setExtraEquipment}
        selected={extraEquipment}
      /> : null}
  </>;
  const clientFields = <>
      <label className="field-wide field-pair">{startFrom === "client" ? "Контакт на площадке" : "Клиент (контакт на площадке)"}
        <Select
          key={contactsKey}
          disabled={!clientReady || shownContacts.length === 0}
          onChange={(event) => selectClient(event.target.value)}
          value={siteContactId}
        >
          <option value="">{contactPlaceholder}</option>
          {orderedContacts.map((person) => (
            <option key={`client-${person.contactId}`} value={person.contactId}>
              {contactLabel(person)}
            </option>
          ))}
        </Select>
      </label>
      <label className="field-wide field-pair">Кто обратился
        <Select
          key={contactsKey}
          disabled={!clientReady || shownContacts.length === 0}
          onChange={(event) => selectInitiator(event.target.value)}
          value={initiatorContactId}
        >
          <option value="">{contactPlaceholder}</option>
          {orderedContacts.map((person) => (
            <option key={`initiator-${person.contactId}`} value={person.contactId}>
              {contactLabel(person)}
            </option>
          ))}
        </Select>
      </label>
      <label className="field-wide field-pair">Плательщик
        <Select disabled={!clientReady} onChange={(event) => setPayerChoice(event.target.value)} value={clientPlan.payerId ?? ""}>
          <option disabled value="">{clientReady ? "Не выбран" : contactPlaceholder}</option>
          {payerOptions.map((payer) => <option key={payer.id} value={payer.id}>{payer.name}</option>)}
        </Select>
      </label>
      {clientPlan.needsReason ? <label className="field-wide field-pair">Почему другой плательщик *<input maxLength={300} name="payerOverrideReason" required /></label> : null}
      {clientPlan.otherSite ? <label className="field-check field-wide task-device-moved">
        <input checked={deviceMoved} onChange={(event) => { setDeviceMoved(event.target.checked); setPayerChoice(""); }} type="checkbox" />
        <span>Прибор переехал на эту площадку<small>{deviceMoved ? "При создании задачи прибор будет перенесён, это останется в его истории" : `Без отметки прибор останется на площадке «${selectedEquipment?.site ?? "—"}», клиент изменится только в задаче`}</small></span>
      </label> : null}
  </>;

  return <DialogForm busy={busy} description={mail ? "Поля заполнены по письму. Проверьте их: после создания клиенту уйдёт автоответ с номером заявки." : "Выберите прибор, и клиент с плательщиком подставятся сами. Поля со звёздочкой обязательны."} asPage backLabel={mail ? "К письмам" : "К задачам"} onOpenChange={onOpenChange} onSubmit={submit} open={open} size="lg" submitLabel="Создать задачу" title={mail ? "Задача из письма" : "Новая задача"}>
      {mail ? <MailSourcePanel mail={mail} /> : null}
      <div className="task-form-start field-wide">
        <ViewSwitch items={[{ value: "device", label: "По прибору" }, { value: "client", label: "По клиенту" }]} label="С чего начать задачу" onValueChange={changeStart} value={startFrom} />
        <span>{startFrom === "client" ? "Одна задача на несколько приборов клиента" : "Прибор, и клиент подставится сам"}</span>
      </div>
      {startFrom === "client" ? <>
        <h3 className="task-form-step field-wide"><span>1</span>Клиент</h3>
        <ClientSiteField onChange={selectClientSite} sites={sites} value={clientSiteId} />
        {clientFields}
        <h3 className="task-form-step field-wide"><span>2</span>Приборы</h3>
        <ClientDevicePicker onChange={changeClientDevices} selected={taskDevices} siteId={clientSiteId} />
        {devicePayers.size > 1 ? <p className="form-hint form-hint--warning field-wide">У выбранных приборов разные плательщики. В задаче будет один, он указан в поле «Плательщик».</p> : null}
      </> : <>
        <h3 className="task-form-step field-wide"><span>1</span>Прибор</h3>
        {deviceFields}
        <h3 className="task-form-step field-wide"><span>2</span>Клиент</h3>
        {clientFields}
      </>}
      <h3 className="task-form-step field-wide"><span>3</span>Что сделать</h3>
      <label className="field-wide field-pair">Название задачи *<input defaultValue={initialTitle} maxLength={200} name="title" placeholder="Например, не включается анализатор" required /></label>
      <WorkTypesPicker onChange={changeWorkTypes} options={activeWorkTypes.map((item) => ({ value: item.code ?? item.id, label: item.name }))} value={selectedWorkTypes} />
      {/* Гарантию решает координатор при создании: инженер этого может и не знать (встреча 16.11). */}
      <label>Гарантия<Select defaultValue="" name="workModifier"><option value="">Не гарантия</option><option value="G">Гарантийный случай</option><option value="N">Вина клиента (неправильная эксплуатация)</option></Select></label>
      <label className="task-priority-check">
        <input
          checked={priority === "urgent"}
          onChange={(event) => changePriority(event.target.checked)}
          type="checkbox"
        />
        <span className="task-priority-check__text">
          <strong>Срочная</strong>
          <small>Выезд в течение 24 часов</small>
        </span>
      </label>
      <label className="field-wide">Причина вызова (со слов клиента)<AutoTextarea defaultValue={initialComment} maxLength={2000} name="comment" placeholder="Что случилось с прибором. Инженер увидит это в акте и сможет уточнить" rows={3} /></label>
      <h3 className="task-form-step field-wide"><span>4</span>Сроки и исполнитель</h3>
      <div className="dialog-form-row-3">
        {/* Заявка не могла поступить завтра: дальше сегодняшнего дня календарь не пускает (миграция 0037). */}
        <label>Дата вызова<DatePicker max={companyToday()} maxMessage="Заявка не могла поступить позже сегодняшнего дня" onChange={setCallDate} value={callDate} /></label>
        <label>Выполнить с *<DatePicker onChange={(value) => { setPeriodTouched(true); setPeriodFrom(value); }} required value={periodFrom} /></label>
        <label>Выполнить до *<DatePicker onChange={(value) => { setPeriodTouched(true); setPeriodTo(value); }} required value={periodTo} /></label>
      </div>
      {canAssignEngineer && engineers.length ? <EngineerSelectField emptyLabel="Назначу позже" engineers={engineers} label="Инженер (можно назначить позже)" onChange={setEngineerId} value={engineerId} /> : null}
      {partsOpen || selectedParts.length > 0 ? <div className="equipment-picker field-wide">
        <span className="equipment-picker__label">Запчасти для выезда</span>
        <PartsMultiPicker
          forSale={partsForSale}
          onChange={setSelectedParts}
          onForSaleChange={setPartsForSale}
          onWarrantyChange={setPartsWarranty}
          value={selectedParts}
          warranty={partsWarranty}
        />
      </div> : <button className="task-form-add field-wide" onClick={() => setPartsOpen(true)} type="button">+ Добавить запчасти со склада (необязательно)</button>}
  </DialogForm>;
}

/**
 * Переписка с клиентом в карточке задачи: письмо, которым пришла заявка, ответы клиента
 * и наши ответы по порядку. Вложения показывает обычная галерея файлов задачи, поэтому
 * открываются и скачиваются они так же и по тем же правам (их проверяет база).
 */
export function TaskMailThread({ messages, canReply, loading, error, onReload, onReply, taskNumber = "", engineerName, period, taskFiles = [], onUploadFiles }: {
  /** Файлы задачи: их можно приложить к ответу (встреча 18.11). */
  readonly taskFiles?: readonly EquipmentFileResponse[];
  /** Загрузить файл с компьютера в задачу и сразу приложить к ответу. */
  readonly onUploadFiles?: (files: readonly File[]) => Promise<readonly EquipmentFileResponse[]>;
  /** Для заготовок ответа: номер заявки, инженер и срок подставляются в текст. */
  readonly taskNumber?: string;
  readonly engineerName?: string | undefined;
  readonly period?: string | undefined;
  readonly messages: readonly TaskMailMessage[];
  readonly canReply: boolean;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onReload: () => void;
  readonly onReply: (body: string, fileIds: readonly string[]) => Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  // Файлы к ответу: выбранные из файлов задачи и загруженные с компьютера.
  const [attached, setAttached] = useState<readonly string[]>([]);
  const [uploaded, setUploaded] = useState<readonly EquipmentFileResponse[]>([]);
  const [pickingFiles, setPickingFiles] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const allFiles = [...taskFiles, ...uploaded.filter((file) => !taskFiles.some((item) => item.id === file.id))];
  const attachedFiles = attached.map((id) => allFiles.find((file) => file.id === id)).filter((file): file is EquipmentFileResponse => Boolean(file));
  const attachedBytes = attachedFiles.reduce((sum, file) => sum + file.byteSize, 0);
  const attachProblem = taskMailAttachmentProblem(attachedFiles.length, attachedBytes);
  const toggleAttached = (id: string) => setAttached((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  const uploadFromComputer = async (list: FileList | null) => {
    if (!list || list.length === 0 || !onUploadFiles) return;
    setUploading(true);
    try {
      const added = await onUploadFiles([...list]);
      setUploaded((current) => [...current, ...added]);
      setAttached((current) => [...current, ...added.map((file) => file.id).filter((id) => !current.includes(id))]);
      toast.success(added.length === 1 ? `Файл «${added[0]?.originalName}» добавлен в задачу и приложен к ответу` : `Файлы добавлены в задачу и приложены к ответу: ${added.length}`);
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : "Не получилось загрузить файл");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };
  const refusal = taskMailReplyRefusal(draft);
  // Кому уйдёт ответ и с какой темой, видно до отправки: правило то же, что в базе.
  const replyTo = taskMailReplyAddress(messages);
  const replySubject = taskMailReplySubject(messages);
  const templates = taskMailReplyTemplates({ taskNumber, engineerName, period });
  const useTemplate = (text: string) => {
    // Заготовку не вписываем поверх начатого текста: дописываем ниже.
    setDraft((current) => current.trim() ? `${current.trimEnd()}\n\n${text}` : text);
    window.requestAnimationFrame(() => document.getElementById("task-mail-reply")?.focus());
  };
  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Та же проверка, что в базе: пустой ответ клиенту не уходит.
    if (refusal) { toast.warning(refusal); return; }
    if (attachProblem) { toast.warning(attachProblem); return; }
    setSending(true);
    try {
      await onReply(draft, attached);
      setDraft("");
      setAttached([]);
      setPickingFiles(false);
      toast.success("Ответ встал в очередь: он уйдёт клиенту ответом на его письмо");
    } catch (sendError) {
      toast.error(sendError instanceof Error ? sendError.message : "Не получилось отправить ответ клиенту");
    } finally {
      setSending(false);
    }
  };
  if (loading) return <ResourceState status="loading" title="Загружаем переписку" />;
  if (error) return <ResourceState description={error} onRetry={onReload} status="error" title="Переписка не загрузилась" />;
  return <div className="task-mail">
    <ol className="task-mail__list">
      {messages.map((message) => {
        const author = taskMailAuthor(message.author);
        // Код ошибки отправки показываем по-русски, тем же словарём, что и журнал уведомлений.
        const status = taskMailReplyStatus(message, notificationErrorText);
        const files = message.attachments.map((attachment) => taskMailAttachmentFile(message, attachment));
        return <li className={`task-mail__item task-mail__item--${message.direction}`} key={message.id}>
          <header className="task-mail__head">
            <strong>{message.direction === "incoming" ? author.name : `Ответ · ${author.name}`}</strong>
            <span className="task-mail__when">{formatTaskDate(message.occurredAt, true)}</span>
            {status ? <StatusBadge tone={message.status === "sent" ? "success" : message.status === "failed" ? "danger" : "info"}>{status}</StatusBadge> : null}
          </header>
          <p className="task-mail__meta">
            {message.direction === "incoming"
              ? author.address && author.address !== author.name ? `от ${author.address}` : "письмо клиента"
              : message.recipient ? `кому: ${message.recipient}` : "ответ клиенту"}
            {message.subject ? ` · тема: ${message.subject}` : ""}
          </p>
          <pre className="task-mail__body">{message.body || "Письмо без текста"}</pre>
          {files.length ? <div className="task-mail__files">
            <h4>Вложения</h4>
            <FileGallery files={files} showKind={false} />
          </div> : null}
          {taskMailReplyLost(message)
            ? <p className="task-mail__warning" role="status">Ответ клиенту не ушёл. Напишите его заново или свяжитесь по телефону.</p>
            : null}
        </li>;
      })}
    </ol>
    {canReply ? <form aria-label="Ответ клиенту" className="mail-compose" onSubmit={(event) => void send(event)}>
      <header className="mail-compose__head">
        <h4>Ответ клиенту</h4>
        <dl>
          <div><dt>Кому</dt><dd>{replyTo ? <span className="mail-compose__to">{replyTo}</span> : <span className="muted">отправителю письма</span>}</dd></div>
          <div><dt>Тема</dt><dd>{replySubject}</dd></div>
        </dl>
      </header>
      <div className="mail-compose__templates" role="group" aria-label="Заготовки ответа">
        <span>Заготовки:</span>
        {templates.map((template) => <button key={template.key} onClick={() => useTemplate(template.text)} type="button">{template.label}</button>)}
      </div>
      <AutoTextarea
        aria-label="Текст ответа клиенту"
        className="mail-compose__body"
        id="task-mail-reply"
        maxLength={MAX_TASK_MAIL_REPLY}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Напишите клиенту, например: инженер приедет в среду после обеда, перед выездом позвонит"
        rows={6}
        value={draft}
      />
      {attachedFiles.length ? <ul aria-label="Файлы к ответу" className="mail-compose__attached">
        {attachedFiles.map((file) => <li key={file.id}><span>{file.originalName}</span><small>{fileSizeLabel(file.byteSize)}</small><button aria-label={`Убрать «${file.originalName}»`} onClick={() => toggleAttached(file.id)} type="button">×</button></li>)}
      </ul> : null}
      {/* 18.11: одна скрепка вместо двух кнопок и без пояснений — как в почте. */}
      <footer className="mail-compose__foot">
        <div className="mail-compose__clip">
          {allFiles.length || onUploadFiles ? <button aria-expanded={pickingFiles} aria-label="Приложить файлы" className="mail-compose__clip-button" onClick={() => setPickingFiles((open) => !open)} title="Приложить файлы" type="button">
            <svg aria-hidden="true" height="18" viewBox="0 0 24 24" width="18"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" /></svg>
            {attachedFiles.length ? <span className="mail-compose__clip-count">{attachedFiles.length}</span> : null}
          </button> : null}
          {attachProblem ? <span className="mail-compose__warning">{attachProblem}</span> : null}
          {pickingFiles ? <div className="mail-compose__menu" role="dialog" aria-label="Файлы к ответу">
            {allFiles.length ? <ul className="mail-compose__picker">
              {allFiles.map((file) => <li key={file.id}><label><input checked={attached.includes(file.id)} onChange={() => toggleAttached(file.id)} type="checkbox" /><span>{file.originalName}</span><small>{fileSizeLabel(file.byteSize)}</small></label></li>)}
            </ul> : null}
            <div className="mail-compose__menu-actions">
              {onUploadFiles ? <><Button busy={uploading} busyLabel="Загружаем…" className="button--compact" onClick={() => fileInput.current?.click()} variant="ghost">С компьютера…</Button><input hidden multiple onChange={(event) => void uploadFromComputer(event.target.files)} ref={fileInput} type="file" /></> : null}
              <Button className="button--compact" onClick={() => setPickingFiles(false)}>Готово</Button>
            </div>
          </div> : null}
        </div>
        <div className="mail-compose__actions">
          {draft ? <Button disabled={sending} onClick={() => setDraft("")} variant="ghost">Очистить</Button> : null}
          <Button busy={sending} busyLabel="Отправляем…" disabled={sending || Boolean(refusal)} icon="mail" type="submit">Отправить</Button>
        </div>
      </footer>
    </form> : <p className="form-hint">Отвечать клиенту по задаче может координатор или руководитель. Переписку читают они и инженер задачи.</p>}
  </div>;
}

export function TaskCard({ card, workTypes = [], onBack, onChanged, onOpenRelated, initialTab = "overview", backLabel = "К задачам" }: {
  /** Подпись кнопки «назад»: «К прибору», если задачу открыли из паспорта. */
  readonly backLabel?: string;
  readonly card: TaskCardResponse;
  readonly workTypes?: readonly ReferenceCatalogValue[];
  readonly onBack: () => void;
  readonly onChanged: () => Promise<void>;
  readonly onOpenRelated: (id: string) => Promise<void>;
  readonly initialTab?: "overview" | "result" | "materials" | "parts" | "history" | "mail";
}) {
  const [suggestions, setSuggestions] = useState<readonly AssignmentSuggestionRecord[]>([]);
  const [engineerId, setEngineerId] = useState("");
  const [assignDialogOpen, setAssignDialogOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionDialog, setActionDialog] = useState<"cancel" | "return_for_rework" | null>(null);
  const [actOpen, setActOpen] = useState(false);
  const [actRowsEditing, setActRowsEditing] = useState(false);
  const [resultEditing, setResultEditing] = useState(false);
  const [overviewEditing, setOverviewEditing] = useState(false);
  const [editWorkTypes, setEditWorkTypes] = useState<readonly string[]>([]);
  // Ещё приборы задачи (0077): координатор добавляет и убирает их отдельным окном.
  const [devicesEditing, setDevicesEditing] = useState(false);
  // Окно «Создать плановые ТО?» после приёма инсталляции (созвон 28.11).
  const [installationOpen, setInstallationOpen] = useState(false);
  const [editDevices, setEditDevices] = useState<readonly EquipmentApiRecord[]>([]);
  const [addingDevice, setAddingDevice] = useState(false);
  // Вкладки карточки: свойства, работа и акт (результат и файлы), запчасти, письмо клиента, история.
  // «Свойства» — вкладка, а не правая колонка (просьба 17.11); инженер сразу попадает в «Работу и акт».
  const [detailTab, setDetailTab] = useState<"props" | "work" | "parts" | "history" | "mail">(initialTab === "history" ? "history" : initialTab === "parts" ? "parts" : initialTab === "mail" ? "mail" : initialTab === "overview" && !card.isTaskEngineer ? "props" : "work");
  // Переписка с клиентом: грузим отдельно от карточки, как резервы склада.
  const [mailThread, setMailThread] = useState<readonly TaskMailMessage[]>([]);
  const [mailLoading, setMailLoading] = useState(true);
  const [mailError, setMailError] = useState<string | null>(null);
  const [canReplyMail, setCanReplyMail] = useState(false);
  const [resultCatalogs, setResultCatalogs] = useState<{ readonly reasons: readonly ReferenceCatalogValue[]; readonly workTypes: readonly ReferenceCatalogValue[] }>({ reasons: [], workTypes: [] });
  const task = card.task;
  // Черновик результата работ читаем один раз на открытие окна: инженер заполняет его
  // на выезде, и обрыв связи или перезагрузка страницы не должны стирать набранное.
  const closureDraft = useMemo(() => (resultEditing ? readClosureDraft(task.id) : null), [resultEditing, task.id]);
  // Файлы, которые не дошли: держим в памяти страницы, чтобы отправить снова одной кнопкой.
  // В браузерное хранилище файл не положить, поэтому при перезагрузке их придётся выбрать заново.
  const [pendingUploads, setPendingUploads] = useState<readonly PendingUpload[]>([]);
  const [retrying, setRetrying] = useState(false);
  // Последний отправленный результат: нужен, чтобы при повторе привязать фото акта к задаче.
  const lastResultPayload = useRef<Parameters<typeof m2Api.updateTaskResult>[1] | null>(null);
  type PartDraft = Omit<TaskPartPosition, "id" | "quantity"> & { readonly key: string; readonly quantity: string };
  const toPartDrafts = (parts: readonly TaskPartPosition[]): readonly PartDraft[] => parts.map((part) => ({
    key: part.id,
    articleNumber: part.articleNumber,
    name: part.name,
    quantity: String(part.quantity),
    condition: part.condition
  }));
  // Руками правят только позиции, которые не пришли из резерва склада.
  const manualParts = card.parts.filter((part) => !part.reservationId);
  const [partDrafts, setPartDrafts] = useState<readonly PartDraft[]>(() => toPartDrafts(manualParts));
  const [partsEditing, setPartsEditing] = useState(false);
  const [reservations, setReservations] = useState<readonly StockReservationRecord[]>([]);
  const [reservationsLoading, setReservationsLoading] = useState(true);
  const [reservationsError, setReservationsError] = useState<string | null>(null);
  const [canReserveParts, setCanReserveParts] = useState(false);
  const initialAct = buildWorkAct(card);
  const [actEquipmentRows, setActEquipmentRows] = useState<readonly WorkActEquipmentRow[]>(initialAct.equipment);
  const [actWorkRows, setActWorkRows] = useState<readonly WorkActWorkRow[]>(initialAct.works);
  const canAssign = card.availableActions.some((action) => action.code === "assign");
  // Сменить инженера можно, пока задача не на проверке: например, если назначенный заболел.
  const canReassign = card.canReassign === true;
  const canCloseReview = card.availableActions.some((action) => action.code === "verify_closure" || action.code === "close");
  const canReturnReview = card.availableActions.some((action) => action.code === "return_for_rework");

  useEffect(() => {
    if (!partsEditing) setPartDrafts(toPartDrafts(card.parts.filter((part) => !part.reservationId)));
  }, [card.parts, task.id, partsEditing]);

  // Резервы задачи грузим отдельно: они нужны и во вкладке «Запчасти», и в форме результата.
  const loadReservations = async () => {
    setReservationsLoading(true);
    try {
      setReservations(await m2Api.taskReservations(task.id));
      setReservationsError(null);
    } catch (loadError) {
      setReservations([]);
      setReservationsError(loadError instanceof Error ? loadError.message : "Не получилось загрузить резервы задачи");
    } finally {
      setReservationsLoading(false);
    }
  };
  useEffect(() => { void loadReservations(); }, [task.id]);

  const loadMailThread = async () => {
    setMailLoading(true);
    try {
      setMailThread(await m2Api.taskMailThread(task.id));
      setMailError(null);
    } catch (loadError) {
      setMailThread([]);
      setMailError(loadError instanceof Error ? loadError.message : "Не получилось загрузить переписку по задаче");
    } finally {
      setMailLoading(false);
    }
  };
  useEffect(() => { void loadMailThread(); }, [task.id]);
  // Право на ответ проверяет база (есть письмо, есть права на задачу): экран повторяет её ответ.
  useEffect(() => {
    void m2Api.canReplyTaskMail(task.id).then(setCanReplyMail).catch(() => setCanReplyMail(false));
  }, [task.id]);
  useEffect(() => {
    void m2Api.hasPermission("warehouse.write").then(setCanReserveParts).catch(() => setCanReserveParts(false));
  }, []);

  useEffect(() => {
    const next = buildWorkAct(card);
    setActEquipmentRows(next.equipment);
    setActWorkRows(next.works);
  }, [task.id]);

  useEffect(() => {
    if ((!canAssign && !canReassign) || !card.equipment) return;
    // Подсказка смотрит и на компетенции, и на занятость инженера в дни самой задачи.
    void m2Api.taskAssignmentSuggestions(task.id, card.equipment.manufacturer, card.equipment.model, {
      periodFrom: task.periodFrom, periodTo: task.periodTo, visitDate: task.visitDate
    })
      .then((items) => {
        const ranked = rankAssignmentCandidates(items);
        setSuggestions(ranked);
        // Смена инженера: сразу выбран другой; инженер из плана ТО у новой задачи — выбран он.
        setEngineerId(preselectedEngineerId(ranked, card.engineer?.id, canReassign));
      })
      .catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить список инженеров"));
  }, [task.id, canAssign, canReassign, card.equipment?.id, task.periodFrom, task.periodTo, task.visitDate]);

  useEffect(() => {
    // Справочники для формы результата грузим, когда её открывают.
    if (!resultEditing) return;
    void Promise.all([m2Api.listCatalogValues("task-reasons"), m2Api.listCatalogValues("work-types")])
      .then(([reasons, types]) => setResultCatalogs({ reasons: reasons.filter((item) => item.isActive), workTypes: types }))
      .catch(() => toast.warning("Не получилось загрузить справочник причин. Обновите страницу, если списка нет."));
  }, [resultEditing]);
  const taskTypeCodes = [task.workTypeCode ?? card.workType?.code, ...(task.extraWorkTypeCodes ?? [])];
  const hoursRequired = (resultCatalogs.workTypes.length ? resultCatalogs.workTypes : workTypes)
    .some((item) => taskTypeCodes.includes(item.code ?? item.id) && item.attributes.requiresHours === true);

  const perform = async (code: string, suppliedComment?: string) => {
    setBusy(true);
    setFormError(null);
    try {
      if (code === "assign") {
        if (!engineerId) throw new Error("Выберите инженера");
        if (canReassign) await m2Api.reassignTask(task.id, engineerId);
        else await m2Api.assignTask(task.id, engineerId);
        setAssignDialogOpen(false);
      } else if (code === "verify_closure") {
        await m2Api.acceptTaskClosure(task.id, "Проверено координатором");
      } else if (code === "cancel") {
        if (!suppliedComment?.trim()) throw new Error("Укажите причину отмены задачи");
        await m2Api.transitionTask(task.id, "cancelled", { cancellationReason: suppliedComment.trim() });
      } else if (code === "return_for_rework") {
        if (!suppliedComment?.trim()) throw new Error("Укажите, что нужно доработать инженеру");
        await m2Api.transitionTask(task.id, "in_progress", { reworkComment: suppliedComment.trim() });
      } else {
        const target = card.availableActions.find((action) => action.code === code)?.targetStatus;
        if (!target) throw new Error("Это действие сейчас недоступно");
        await m2Api.transitionTask(task.id, target);
      }
      // Подтверждение сразу после действия: оно уже выполнено, даже если обновление экрана не удастся.
      const engineerName = suggestions.find((item) => item.engineerId === engineerId)?.fullName;
      const done: Readonly<Record<string, string>> = {
        assign: engineerName ? `Инженер назначен: ${engineerName}` : "Инженер назначен",
        verify_closure: "Работа принята, задача закрыта",
        close: "Задача закрыта",
        cancel: "Задача отменена",
        return_for_rework: "Задача возвращена инженеру на доработку"
      };
      toast.success(done[code] ?? "Статус задачи изменён");
      // Прибор установлен: предлагаем плановые ТО (созвон 28.11). Без согласия ничего не создаём.
      if ((code === "verify_closure" || code === "close") && canManageTask && isInstallationTask(task) && card.equipment) setInstallationOpen(true);
      try {
        await onChanged();
      } catch (refreshError) {
        toast.warning(refreshError instanceof Error ? `Действие выполнено, но экран не обновился: ${refreshError.message}` : "Действие выполнено, обновите страницу");
      }
      return true;
    } catch (actionError) {
      toast.error(actionError instanceof Error ? actionError.message : "Не получилось изменить задачу");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const updatePartDraft = (index: number, patch: Partial<Omit<PartDraft, "key">>) => {
    setPartDrafts((current) => current.map((part, partIndex) => partIndex === index ? { ...part, ...patch } : part));
  };
  const addPartDraft = () => {
    setPartDrafts((current) => [...current, {
      key: `new-${Date.now()}-${current.length}`,
      articleNumber: "",
      name: "",
      quantity: "1",
      condition: "N"
    }]);
    setPartsEditing(true);
  };
  const saveParts = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const items = partDrafts.map((part) => ({
        articleNumber: part.articleNumber,
        name: part.name,
        quantity: Number(part.quantity.replace(",", ".")),
        condition: part.condition
      }));
      const stored = await m2Api.replaceTaskParts(task.id, items);
      setPartDrafts(toPartDrafts(stored.items));
      setPartsEditing(false);
      await onChanged();
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : "Не получилось сохранить запчасти");
    } finally {
      setBusy(false);
    }
  };

  const openDevicesEditing = () => {
    setFormError(null);
    setEditDevices(card.extraEquipment ?? []);
    setAddingDevice(false);
    setDevicesEditing(true);
  };

  const saveDevices = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      await m2Api.updateTaskEquipment(task.id, editDevices.filter((device) => device.id !== card.equipment?.id).map((device) => device.id));
      setDevicesEditing(false);
      toast.success("Приборы задачи сохранены");
      await onChanged();
    } catch (saveError) {
      const text = saveError instanceof Error ? saveError.message : "Не получилось сохранить приборы";
      setFormError(text);
      toast.error(text);
    } finally {
      setBusy(false);
    }
  };

  const saveOverview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      const data = new FormData(event.currentTarget);
      const periodFrom = taskCalendarDate(String(data.get("periodFrom") ?? ""));
      const periodTo = taskCalendarDate(String(data.get("periodTo") ?? ""));
      const callDate = taskCalendarDate(String(data.get("callDate") ?? ""));
      const visitValue = String(data.get("visitDate") ?? "").trim();
      const visitDate = visitValue ? taskCalendarDate(visitValue) : undefined;
      if (isFutureCompanyDate(callDate)) throw new Error("Дата вызова не может быть из будущего: заявка не могла поступить позже сегодняшнего дня");
      if (editWorkTypes.length === 0) throw new Error("Выберите хотя бы один вид работ");
      const periodProblem = taskPeriodProblem({ periodFrom, periodTo, callDate });
      if (periodProblem) throw new Error(periodProblem);
      if (visitDate && visitDate < callDate) throw new Error("Дата выезда не может быть раньше даты вызова");
      // Время работ из акта относится к дню выезда: при смене даты переносим его на новый день.
      const hasActTimes = Boolean(task.workStartedAt || task.workFinishedAt);
      if (!visitDate && hasActTimes) throw new Error("В результате работ указано время работ, поэтому дату выезда нельзя очистить");
      const movedTimes = visitDate && visitDate !== task.visitDate && hasActTimes ? {
        ...(task.workStartedAt ? { workStartedAt: companyDateTimeToIso(visitDate, companyTime(task.workStartedAt)) } : {}),
        ...(task.workFinishedAt ? { workFinishedAt: companyDateTimeToIso(visitDate, companyTime(task.workFinishedAt)) } : {})
      } : {};
      await m2Api.updateTaskOverview(task.id, {
        title: String(data.get("title") ?? "").trim(),
        workTypeCode: editWorkTypes[0] ?? "",
        priority: data.get("urgent") === "on" ? "urgent" : "planned",
        workModifier: (String(data.get("workModifier") ?? "") || null) as "G" | "N" | null,
        extraWorkTypeCodes: editWorkTypes.slice(1),
        periodFrom,
        periodTo,
        callDate,
        ...(visitDate ? { visitDate } : {}),
        ...movedTimes
      });
      setOverviewEditing(false);
      await onChanged();
    } catch (saveError) {
      const text = saveError instanceof Error ? saveError.message : "Не получилось сохранить задачу";
      setFormError(text);
      toast.error(text);
    } finally {
      setBusy(false);
    }
  };

  // Текущее фото акта: то, что записано в закрытии, иначе последнее загруженное.
  const latestActFile = card.files.find((file) => file.id === card.closure?.actFileId) ?? [...card.files].reverse().find((file) => file.kind === "act");
  const photoCount = card.files.filter((file) => file.kind === "photo").length;
  const videoCount = card.files.filter((file) => file.kind === "video").length;
  const mediaQuotaError = (photos: number, videos: number): string | null => {
    if (photoCount + photos > 10) return `К задаче можно приложить не больше 10 фото. Уже есть ${photoCount}, можно добавить ещё ${Math.max(0, 10 - photoCount)}.`;
    if (videoCount + videos > 2) return `К задаче можно приложить не больше 2 видео. Уже есть ${videoCount}, можно добавить ещё ${Math.max(0, 2 - videoCount)}.`;
    return null;
  };

  /**
   * Отправляет файлы по одному и возвращает, что успело дойти. Останавливается на первой
   * неудаче: если связь оборвалась, следующие попытки только тратят время инженера.
   */
  const sendFiles = async (items: readonly PendingUpload[]): Promise<{ readonly done: readonly PendingUpload[]; readonly error?: string }> => {
    const done: PendingUpload[] = [];
    for (const item of items) {
      try {
        const uploaded = await m2Api.uploadTaskFiles(task.id, [item.file], item.kind);
        // Фото акта надо не только загрузить, но и привязать к результату работ.
        if (item.kind === "act") {
          const actFileId = [...uploaded].reverse().find((file) => file.kind === "act")?.id;
          const payload = lastResultPayload.current;
          if (actFileId && payload) await m2Api.updateTaskResult(task.id, { ...payload, actFileId });
        }
        done.push(item);
      } catch (error) {
        return { done, error: error instanceof Error ? error.message : "связь прервалась" };
      }
    }
    return { done };
  };

  const retryUploads = async () => {
    if (pendingUploads.length === 0) return;
    setRetrying(true);
    try {
      const { done, error } = await sendFiles(pendingUploads);
      const left = pendingAfterRetry(pendingUploads, done);
      setPendingUploads(left);
      if (left.length === 0) toast.success("Файлы загружены");
      else toast.warning(`${pendingUploadsText(left)}: ${error ?? "связь прервалась"}`);
      await onChanged();
    } finally {
      setRetrying(false);
    }
  };

  const saveResult = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      const data = new FormData(event.currentTarget);
      const existingActId = card.closure?.actFileId ?? latestActFile?.id;
      const actFiles = data.getAll("actPhoto").filter((item): item is File => item instanceof File && item.size > 0);
      const media = data.getAll("fieldMedia").filter((item): item is File => item instanceof File && item.size > 0);
      const videos = media.filter((file) => file.type.startsWith("video/"));
      const photos = media.filter((file) => !file.type.startsWith("video/"));
      // Лимит базы: 10 фото и 2 видео на задачу. Проверяем до сохранения, чтобы не загрузить часть.
      const quotaError = mediaQuotaError(photos.length, videos.length);
      if (quotaError) throw new Error(quotaError);
      const numberField = (name: string) => String(data.get(name) ?? "").trim() === "" ? null : Number(String(data.get(name)).replace(",", "."));
      const reasonCode = String(data.get("reasonCode") ?? "") || null;
      // Дата выезда и время работ из акта: время относится к дню выезда, по часам компании (Москва).
      const visitRaw = String(data.get("visitDate") ?? "").trim();
      const startTime = parseDisplayTime(String(data.get("workStartTime") ?? ""));
      const finishTime = parseDisplayTime(String(data.get("workFinishTime") ?? ""));
      if (startTime === null || finishTime === null) throw new Error("Время работ укажите как чч:мм, например 9:30 или 0930");
      if ((startTime || finishTime) && !visitRaw) throw new Error("Укажите дату выезда: к ней относится время работ");
      if (startTime && finishTime && finishTime < startTime) throw new Error("Время окончания работ раньше времени начала");
      const visitDate = visitRaw ? taskCalendarDate(visitRaw) : null;
      if (visitDate && task.callDate && visitDate < task.callDate) throw new Error(`Дата выезда раньше даты вызова (${formatTaskDate(task.callDate)})`);
      // Счётчик прибора только растёт: уменьшение не принимает и база (миграция 0038).
      const meterRefusal = meterReadingRefusal(numberField("meterReading") ?? undefined, card.equipment?.lastMeterReading);
      if (meterRefusal) throw new Error(meterRefusal);
      // Отправляем только изменённое: координатор, поправив опечатку в старой задаче, не запишет в неё чужую дату.
      const visitChanged = visitDate !== (task.visitDate ?? null);
      const startChanged = startTime !== companyTime(task.workStartedAt);
      const finishChanged = finishTime !== companyTime(task.workFinishedAt);
      const actTimes = {
        ...(visitChanged ? { visitDate } : {}),
        ...(visitChanged || startChanged ? { workStartedAt: visitDate && startTime ? companyDateTimeToIso(visitDate, startTime) : null } : {}),
        ...(visitChanged || finishChanged ? { workFinishedAt: visitDate && finishTime ? companyDateTimeToIso(visitDate, finishTime) : null } : {})
      };
      const workModifier = (String(data.get("workModifier") ?? "") || null) as "G" | "N" | null;
      const payload = {
        callReason: String(data.get("callReason") ?? "").trim(),
        workDescription: String(data.get("workDescription") ?? "").trim(),
        recommendations: String(data.get("recommendations") ?? "").trim(),
        userRemarks: String(data.get("userRemarks") ?? "").trim(),
        workCompleted: data.get("workCompleted") === "on",
        apparatusApproved: data.get("apparatusApproved") === "on",
        customerHasNoClaims: data.get("customerHasNoClaims") === "on",
        continuedInPrimary: data.get("continuedInPrimary") === "on",
        ...actTimes,
        // Отправляем только то, что поменяли: так не сотрём значение, которого нет в списке.
        ...(data.has("reasonCode") && reasonCode !== (task.reasonCode ?? card.reason?.code ?? null) ? { reasonCode } : {}),
        ...(data.has("workModifier") && workModifier !== (task.workModifier ?? null) ? { workModifier } : {}),
        ...(data.has("meterReading") && numberField("meterReading") !== (task.meterReading ?? null) ? { meterReading: numberField("meterReading") } : {}),
        ...(data.has("hours") && numberField("hours") !== (task.hours ?? null) ? { hours: numberField("hours") } : {})
      };
      // Сначала текст: если база его не примет, файлы не загрузятся зря.
      await m2Api.updateTaskResult(task.id, { ...payload, ...(existingActId ? { actFileId: existingActId } : {}) });
      // Отметки «установлена» по выданным со склада запчастям: результат уже сохранён,
      // поэтому неудачу показываем предупреждением, а не теряем весь ввод.
      // На проверке, в закрытой и отменённой задаче база отметки больше не принимает,
      // в том числе у координатора: не дёргаем её и не пугаем предупреждением на ровном месте.
      if (task.equipmentId && !TERMINAL_MARK_STATUSES.includes(task.status) && reservations.some((item) => item.status === "issued")) {
        try {
          await m2Api.setTaskPartsInstalled(task.id, data.getAll("installedReservation").map(String));
          await loadReservations();
        } catch (markError) {
          toast.warning(markError instanceof Error ? `Результат сохранён, но отметки об установке не записались: ${markError.message}` : "Результат сохранён, отметки об установке не записались");
        }
      }
      // Файлы идут по одному: при обрыве видно, какие именно не дошли, и повтор
      // отправит только их, а не загрузит дошедшие второй раз.
      lastResultPayload.current = payload;
      const queue: PendingUpload[] = [
        ...actFiles.map((file) => ({ kind: "act" as const, file })),
        ...photos.map((file) => ({ kind: "photo" as const, file })),
        ...videos.map((file) => ({ kind: "video" as const, file }))
      ];
      // Черновик убираем здесь: текст уже сохранён, и при следующем открытии он
      // подставил бы старое поверх сохранённого. Файлы к черновику отношения не имеют.
      clearClosureDraft(task.id);
      const { done, error: uploadError } = await sendFiles(queue);
      const left = pendingAfterRetry(queue, done);
      if (left.length) {
        setPendingUploads(left);
        setResultEditing(false);
        toast.warning(`Результат сохранён, но ${pendingUploadsText(left).toLowerCase()}. Нажмите «Отправить снова» в карточке задачи: ${uploadError ?? "связь прервалась"}`);
        await onChanged();
        return;
      }
      setPendingUploads([]);
      setResultEditing(false);
      await onChanged();
    } catch (saveError) {
      const text = saveError instanceof Error ? saveError.message : "Не получилось сохранить результат";
      setFormError(text);
      toast.error(text);
    } finally {
      setBusy(false);
    }
  };

  const uploadTaskMaterials = async (event: ChangeEvent<HTMLInputElement>, kind?: "act" | "photo" | "video" | "document") => {
    const selected = [...(event.target.files ?? [])];
    event.target.value = "";
    if (!selected.length) return;
    const kindOf = (file: File) => kind ?? (file.type.startsWith("video/") ? "video" : file.type.startsWith("image/") ? "photo" : "document");
    const quotaError = mediaQuotaError(selected.filter((file) => kindOf(file) === "photo").length, selected.filter((file) => kindOf(file) === "video").length);
    if (quotaError) { toast.warning(quotaError); return; }
    setBusy(true);
    try {
      const groups = new Map<"act" | "photo" | "video" | "document", File[]>();
      for (const file of selected) {
        const resolved = kind ?? (
          file.type.startsWith("video/") ? "video"
            : file.type.startsWith("image/") ? "photo"
              : "document"
        );
        const bucket = groups.get(resolved) ?? [];
        bucket.push(file);
        groups.set(resolved, bucket);
      }
      for (const [fileKind, files] of groups) {
        await m2Api.uploadTaskFiles(task.id, files, fileKind);
      }
      await onChanged();
    } catch (uploadError) {
      toast.error(uploadError instanceof Error ? uploadError.message : "Не получилось загрузить файлы");
    } finally {
      setBusy(false);
    }
  };

  // Результат правит инженер задачи (пока она в работе) или координатор с полным правом на задачи.
  const canEditResult = card.canSubmitResult === true || card.canSetWorkModifier === true;
  const canUploadFiles = card.canUploadFiles === true || canEditResult;

  // Модификатор русской буквой, как в акте: Г (гарантия) или Н (неправильная эксплуатация).
  const catalogTypes = resultCatalogs.workTypes.length ? resultCatalogs.workTypes : workTypes;
  const extraTypeNames = (task.extraWorkTypeCodes ?? []).map((code) => catalogTypes.find((item) => (item.code ?? item.id) === code)?.name ?? code);
  const workTypeLabel = card.workType?.name
    ? `${[card.workType.name, ...extraTypeNames].join(" + ")}${task.workModifier ? ` · ${task.workModifier === "G" ? "Г" : "Н"}` : ""}`
    : "—";
  const meterLabel = task.meterReading ?? card.closure?.meterReading;
  const contactDetails = [task.customer?.contactPhone, task.customer?.contactEmail].filter(Boolean).join(" · ");
  const canCancel = card.availableActions.some((action) => action.code === "cancel");
  const workflowActions = card.availableActions.filter((action) => action.code !== "assign" && action.code !== "cancel" && (task.status !== "under_review" || (action.code !== "verify_closure" && action.code !== "close" && action.code !== "return_for_rework")));
  // Править задачу целиком, видеть плательщика и договор: только координатор (tasks.write).
  // Ограничения только для инженера этой задачи; координатор и инициатор работают как раньше.
  const engineerOnly = card.isTaskEngineer === true && card.canSetWorkModifier !== true;
  const canManageTask = card.canEditOverview === true && !engineerOnly;
  // Плательщик и договор: по праву на финансы, в том числе в закрытых задачах (для счёта).
  const showFinance = card.canSeeFinance === true;
  // Инженер добавляет файлы и запчасти, когда принял задачу; координатор в любой открытой задаче.
  const canEditPartsNow = card.canEditParts === true && (!engineerOnly || task.status === "in_progress");
  const canAddFilesNow = canUploadFiles && (!engineerOnly || task.status === "in_progress");
  // Что делать дальше по задаче: одна понятная подсказка и главные кнопки над вкладками.
  const hasActPhoto = Boolean(latestActFile);
  // Результат заполняет инженер задачи; координатор может дописать его за инженера.
  const isTaskEngineer = card.canSubmitResult === true;
  const needsResult = task.status === "in_progress" && canEditResult;
  const resultFilled = Boolean(task.callReason?.trim() && task.workDescription?.trim());
  // На проверку только с тремя фото с выезда: без них координатор не сможет закрыть задачу.
  const photosMissing = Math.max(0, MIN_CLOSURE_PHOTOS - photoCount);
  const readyForReview = resultFilled && photosMissing === 0;
  // Проверяющий видит все поля акта, в том числе пустые: так видно, чего не хватает.
  // Остальным показываем только заполненное. Значения берём из задачи, иначе из закрытия.
  const reviewing = task.status === "under_review" && (canCloseReview || canReturnReview);
  const closureRecord = card.closure;
  const workModifierValue = task.workModifier ?? closureRecord?.workModifier;
  const hoursValue = task.hours ?? closureRecord?.hours;
  const modifierText = workModifierValue === "G" ? "Г, гарантийная работа" : workModifierValue === "N" ? "Н, неправильная эксплуатация" : undefined;
  const resultRowsAll: readonly (readonly [label: string, value: string | number | undefined, always: boolean])[] = [
    ["Что сделано", task.workDescription ?? closureRecord?.workDescription, true],
    ["Рекомендации", task.recommendations ?? closureRecord?.recommendations, reviewing],
    ["Замечания пользователя", task.userRemarks ?? closureRecord?.userRemarks, reviewing],
    ["Причина неисправности", card.reason?.name, reviewing],
    reviewing
      ? ["Вид работ", [card.workType?.name, modifierText].filter(Boolean).join(" · ") || undefined, true]
      : ["Гарантия", modifierText, false],
    ["Часы работы", hoursValue ?? (reviewing ? "Не применимо" : undefined), false],
    ["Показание счётчика", meterLabel, reviewing]
  ];
  const resultRows = resultRowsAll.filter(([, value, always]) => always || value !== undefined);
  const reworkNote = task.status === "in_progress" && task.reworkComment ? task.reworkComment : undefined;
  const nextStep: { readonly title: string; readonly hint?: string; readonly tone?: "warning" } | null =
    // Встреча 18.11: «убрать пояснения». В плашке — что сейчас с задачей; текст ниже только там,
    // где это данные: что исправить и сколько фото не хватает.
    canAssign ? { title: "Назначьте инженера" }
      : workflowActions.some((action) => action.code === "accept") ? (card.isTaskEngineer ? { title: "Примите задачу" } : { title: `Задача ждёт, когда инженер${card.engineer ? ` ${card.engineer.fullName}` : ""} её примет` })
        : reworkNote && isTaskEngineer ? { title: "Задачу вернули на доработку", hint: `Что исправить: ${reworkNote}.${photosMissing ? ` Фото с выезда: ${photoCount} из ${MIN_CLOSURE_PHOTOS}.` : ""}`, tone: "warning" }
          : workflowActions.some((action) => action.code === "submit_for_review") && resultFilled ? (photosMissing
            ? { title: "Загрузите фото с выезда", hint: `Нужно минимум ${MIN_CLOSURE_PHOTOS}, сейчас ${photoCount}.`, tone: "warning" as const }
            : { title: "Всё заполнено, можно передать на проверку" })
            : needsResult && isTaskEngineer ? { title: "Заполните результат работ" }
              : needsResult ? { title: `Задача в работе у инженера${card.engineer ? ` ${card.engineer.fullName}` : ""}`, ...(reworkNote ? { hint: `Возвращена на доработку: ${reworkNote}` } : {}) }
                : workflowActions.some((action) => action.code === "activate") ? { title: "Задача запланирована" }
                  : task.status === "under_review" && !canCloseReview && !canReturnReview ? { title: "Задача на проверке" }
                    : null;
  // Строки печатной формы правятся из самой печатной формы (кнопка «Строки акта»).
  const actRowsDialog = (
    <Dialog describeHidden description="Строки нужны только для печатной формы акта и в задаче не сохраняются. Заполните их перед печатью." footer={<Button onClick={() => setActRowsEditing(false)}>Готово</Button>} onOpenChange={setActRowsEditing} open={actRowsEditing} size="lg" title="Строки печатного акта"><section className="work-act-row-editor work-act-row-editor--dialog">
      <h3>Оборудование</h3>
      <div className="work-act-row-editor__list">{actEquipmentRows.map((item, index) => <div className="work-act-row-editor__equipment" key={`equipment-${index}`}><input aria-label={`Наименование прибора ${index + 1}`} onChange={(event) => setActEquipmentRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))} placeholder="Наименование прибора" value={item.name} /><input aria-label={`Серийный номер прибора ${index + 1}`} onChange={(event) => setActEquipmentRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, serialNumber: event.target.value } : row))} placeholder="Серийный номер" value={item.serialNumber} /><input aria-label={`Показание счётчика прибора ${index + 1}`} inputMode="decimal" onChange={(event) => setActEquipmentRows((current) => current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const { meterReading: _meterReading, ...withoutMeter } = row;
        return event.target.value === "" ? withoutMeter : { ...row, meterReading: Number(event.target.value) };
      }))} placeholder="Счётчик" step="any" type="number" value={item.meterReading ?? ""} /><button aria-label={`Удалить прибор ${index + 1}`} className="task-parts-editor__remove" onClick={() => setActEquipmentRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} type="button">×</button></div>)}</div>
      <button className="task-parts-add" onClick={() => setActEquipmentRows((current) => [...current, { name: "", serialNumber: "" }])} type="button">Добавить прибор</button>
      <h3>Выполненные работы</h3>
      <div className="work-act-row-editor__list">{actWorkRows.map((item, index) => <div className="work-act-row-editor__work" key={`work-${index}`}><input aria-label={`Вид работ ${index + 1}`} onChange={(event) => setActWorkRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, name: event.target.value } : row))} placeholder="Вид работ" value={item.name} /><Select aria-label={`Модификатор работ ${index + 1}`} onChange={(event) => setActWorkRows((current) => current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const { modifier: _modifier, ...withoutModifier } = row;
        return event.target.value ? { ...row, modifier: event.target.value as "G" | "N" } : withoutModifier;
      }))} value={item.modifier ?? ""}><option value="">Без модификатора</option><option value="G">Г · гарантийные</option><option value="N">Н · неправильная эксплуатация</option></Select><input aria-label={`Часы работ ${index + 1}`} inputMode="decimal" onChange={(event) => setActWorkRows((current) => current.map((row, rowIndex) => {
        if (rowIndex !== index) return row;
        const { hours: _hours, ...withoutHours } = row;
        return event.target.value === "" ? withoutHours : { ...row, hours: Number(event.target.value) };
      }))} min="0" placeholder="Часы" step="any" type="number" value={item.hours ?? ""} /><button aria-label={`Удалить вид работ ${index + 1}`} className="task-parts-editor__remove" onClick={() => setActWorkRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} type="button">×</button></div>)}</div>
      <button className="task-parts-add" onClick={() => setActWorkRows((current) => [...current, { name: "" }])} type="button">Добавить вид работ</button>
    </section></Dialog>
  );
  if (actOpen) return <><WorkAct act={buildWorkAct(card, { equipment: actEquipmentRows, works: actWorkRows })} onBack={() => setActOpen(false)} onEditRows={() => setActRowsEditing(true)} />{actRowsDialog}</>;
  return <>
    <EntityDetailToolbar actions={<Button onClick={() => setActOpen(true)} variant="secondary">Акт для печати</Button>} backLabel={backLabel} onBack={onBack} />
    <header className="task-head">
      <div className="task-head__meta">
        <span className="task-head__number">{task.number}</span>
        <StatusBadge tone={taskStatusTone(task.status)}>{card.status.name}</StatusBadge>
        {task.priority === "urgent" ? <span className="task-head__flag task-head__flag--urgent">Срочная</span> : null}
        {task.workModifier === "G" ? <span className="task-head__flag task-guarantee-mark">Гарантия</span> : null}
        {task.isOverdue ? <span className="task-head__flag task-head__flag--late">Срок истёк</span> : null}
      </div>
      <h1>{task.title}</h1>
      <p>{[card.workType?.name, task.customer?.siteName].filter(Boolean).join(" · ")}</p>
    </header>
    {nextStep ? <section aria-label="Следующий шаг" className={`task-next-step${nextStep.tone === "warning" ? " task-next-step--warning" : ""}`}>
      <div className="task-next-step__text"><strong>{nextStep.title}</strong>{nextStep.hint ? <span>{nextStep.hint}</span> : null}</div>
      <div className="task-next-step__actions">
        {needsResult ? <Button onClick={() => { setFormError(null); setResultEditing(true); }} variant={workflowActions.length || !isTaskEngineer ? "secondary" : "primary"}>{!isTaskEngineer ? "Заполнить результат за инженера" : resultFilled ? "Изменить результат и фото" : "Заполнить результат и фото"}</Button> : null}
        {canAssign ? <Button disabled={busy || suggestions.length === 0} onClick={() => setAssignDialogOpen(true)}>Назначить инженера</Button> : null}
        {workflowActions.filter((action) => action.code !== "submit_for_review" || readyForReview).map((action) => <Button busy={busy} disabled={busy} key={action.code} onClick={() => void perform(action.code)}>{action.label}</Button>)}
      </div>
    </section> : null}
    {/* Текст результата уже сохранён, а файлы не дошли: отправляем только их, дошедшие не дублируем. */}
    {pendingUploads.length ? <section aria-label="Файлы не загрузились" className="task-next-step task-next-step--warning">
      <div className="task-next-step__text">
        <strong>{pendingUploadsText(pendingUploads)}</strong>
        <span>{pendingUploadNames(pendingUploads)}. Файлы ждут в этой вкладке: если обновить страницу, их придётся выбрать заново.</span>
      </div>
      <div className="task-next-step__actions">
        <Button busy={retrying} disabled={retrying} onClick={() => void retryUploads()}>Отправить снова</Button>
        <Button disabled={retrying} onClick={() => setPendingUploads([])} variant="ghost">Не отправлять</Button>
      </div>
    </section> : null}
    {card.isTaskEngineer && !["closed", "cancelled"].includes(task.status) ? <EngineerPickupNote reservations={reservations} /> : null}
    {task.status === "under_review" && (canCloseReview || canReturnReview) ? <ClosureReview
      busy={busy}
      canClose={canCloseReview}
      canReturn={canReturnReview}
      card={card}
      reservations={reservations}
      onClose={async () => { await perform(card.availableActions.some((action) => action.code === "verify_closure") ? "verify_closure" : "close"); }}
      onReturn={async (comment) => { await perform("return_for_rework", comment); }}
      onShow={(section) => {
        setDetailTab(section);
        // Вкладки ниже блока проверки: показываем их, чтобы не искать прокруткой.
        window.requestAnimationFrame(() => document.querySelector<HTMLElement>("[role='tablist'][aria-label='Разделы карточки задачи']")?.scrollIntoView({ behavior: "smooth", block: "start" }));
      }}
    /> : null}
    <div className="task-layout task-layout--single">
      <div className="task-layout__main">
        {task.callReason ? <section className="task-brief" aria-label="Что случилось"><h2>Что случилось</h2><p>{task.callReason}</p></section> : null}
        <PageTabs items={[
          { value: "props" as const, label: "Свойства" },
          { value: "work" as const, label: "Работа и акт", badge: card.files.length },
          { value: "parts" as const, label: "Запчасти", badge: card.parts.length },
          // Вкладка письма есть только у задач из почты: остальным она не нужна.
          ...(mailThread.length || mailError ? [{ value: "mail" as const, label: "Письмо клиента", badge: mailThread.length }] : []),
          { value: "history" as const, label: "История", badge: card.journal.length }
        ]} label="Разделы карточки задачи" onValueChange={setDetailTab} value={detailTab} />
        {detailTab === "mail" ? <section className="task-section" aria-labelledby={`task-mail-${task.id}`}>
          <header className="task-section__head"><h3 id={`task-mail-${task.id}`}>Переписка с клиентом</h3></header>
          <TaskMailThread
            canReply={canReplyMail}
            engineerName={card.engineer?.fullName}
            period={task.periodFrom || task.periodTo ? formatTaskDateRange(task.periodFrom, task.periodTo) : undefined}
            taskNumber={task.number}
            error={mailError}
            loading={mailLoading}
            messages={mailThread}
            onReload={() => void loadMailThread()}
            onReply={async (body, fileIds) => { await m2Api.sendTaskMailReply(task.id, body, fileIds); await loadMailThread(); }}
            onUploadFiles={async (files) => { const added = await m2Api.uploadTaskFiles(task.id, files, "document"); await onChanged(); return added; }}
            taskFiles={card.files}
          />
        </section> : null}
        {detailTab === "work" ? <div className="task-work">
          <section className="task-section" aria-labelledby={`task-result-${task.id}`}>
            <header className="task-section__head">
              <h3 id={`task-result-${task.id}`}>Результат работ</h3>
              {canEditResult && resultFilled ? <Button onClick={() => { setFormError(null); setResultEditing(true); }} variant="secondary">Изменить результат</Button> : null}
            </header>
            {resultFilled ? <>
              <dl className="task-doc">
                {resultRows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? <span className="is-empty">Не заполнено</span>}</dd></div>)}
              </dl>
              <ul className="task-checks" aria-label="Отметки акта">
                {([["Работы выполнены полностью", task.workCompleted ?? card.closure?.workCompleted], ["Аппарат исправен и допущен", task.apparatusApproved ?? card.closure?.apparatusApproved], ["Заказчик претензий не имеет", task.customerHasNoClaims ?? card.closure?.customerHasNoClaims], ["Продолжение первичной заявки", task.continuedInPrimary]] as const).map(([label, value]) => <li className={value ? "task-checks__on" : undefined} key={label}><span aria-hidden="true">{value ? "✓" : ""}</span>{label}{value ? null : <small>не отмечено</small>}</li>)}
              </ul>
            </> : <div className="task-section__empty">
              <p>{task.status === "in_progress" ? (isTaskEngineer ? "Результат ещё не заполнен." : "Инженер ещё не заполнил результат.") : task.status === "assigned" || task.status === "new" || task.status === "planned" ? (isTaskEngineer ? "Сначала примите задачу." : "Инженер ещё не принял задачу.") : "Результат не заполнен."}</p>
              {canEditResult && task.status === "in_progress" ? <Button onClick={() => { setFormError(null); setResultEditing(true); }} variant={isTaskEngineer ? "primary" : "secondary"}>{isTaskEngineer ? "Заполнить результат" : "Заполнить за инженера"}</Button> : null}
            </div>}
          </section>
          <section className="task-section" aria-labelledby={`task-files-${task.id}`}>
            <header className="task-section__head">
              <h3 id={`task-files-${task.id}`}>Фото и файлы</h3>
              {canAddFilesNow ? <div className="task-section__actions">
                <label className={`button button--secondary task-upload-button${busy ? " is-disabled" : ""}`}><input accept="image/jpeg,image/png,image/webp,image/heic,image/heif" disabled={busy} onChange={(event) => void uploadTaskMaterials(event, "act")} type="file" />{hasActPhoto ? "Заменить фото акта" : "Загрузить фото акта"}</label>
                <label className={`button button--primary task-upload-button${busy ? " is-disabled" : ""}`}><input accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx" disabled={busy} multiple onChange={(event) => void uploadTaskMaterials(event)} type="file" /><Icon name="plus" size={16} />{busy ? "Загружаем…" : "Добавить фото и видео"}</label>
              </div> : null}
            </header>
            <div className="task-files">
              <div className="task-files__group">
                <h4>Фото подписанного акта</h4>
                {/* В этой группе только фото акта: вид файла в подписи плитки повторял бы заголовок. */}
                <FileGallery emptyText={task.status === "in_progress" ? "Ещё не загружено. Без него задачу нельзя передать на проверку." : "Не загружено."} files={latestActFile ? [latestActFile] : []} showKind={false} />
              </div>
              <div className="task-files__group">
                <h4>Фото и видео с выезда <small>{photoCount} из 10 фото, {videoCount} из 2 видео</small></h4>
                <FileGallery emptyText="Пока нет." files={card.files.filter((file) => file.kind === "photo" || file.kind === "video")} />
              </div>
              {card.files.some((file) => file.kind !== "photo" && file.kind !== "video" && file.id !== latestActFile?.id) ? <div className="task-files__group">
                <h4>Документы, письма и прежние фото акта</h4>
                <FileGallery files={card.files.filter((file) => file.kind !== "photo" && file.kind !== "video" && file.id !== latestActFile?.id)} />
              </div> : null}
            </div>
          </section>
        </div> : null}
        {detailTab === "parts" ? <>
          <TaskReservationsSection
            canWrite={canReserveParts}
            loadError={reservationsError}
            loading={reservationsLoading}
            onChanged={async () => { await loadReservations(); await onChanged(); }}
            reservations={reservations}
            taskId={task.id}
            taskInWork={!TERMINAL_MARK_STATUSES.includes(task.status)}
          />
          <section className="task-section" aria-labelledby={`task-parts-${task.id}`}>
          <header className="task-section__head">
            <h3 id={`task-parts-${task.id}`}>Запчасти</h3>
            {canEditPartsNow ? <div className="task-section__actions">
              {manualParts.length > 0 ? <Button onClick={() => setPartsEditing(true)} variant="secondary">Изменить список</Button> : null}
              <Button icon="plus" onClick={addPartDraft}>Добавить запчасть</Button>
            </div> : null}
          </header>
          {card.parts.length > 0
            ? <div className="table-scroll"><table className="data-table task-parts-table"><thead><tr><th scope="col">Артикул</th><th scope="col">Наименование</th><th className="numeric" scope="col">Количество</th><th scope="col">Состояние</th></tr></thead><tbody>
              {card.parts.map((part) => {
                // Строку склад собирает из всех отмеченных резервов одной запчасти: номера берём у них.
                const installed = installedReservationNumbers(part, reservations);
                return <tr key={part.id}><td><strong>{part.articleNumber}</strong></td><td>{part.name}{part.forSale ? <small>для продажи</small> : null}{installed.length ? <small className="task-parts-table__installed">установлена · {installed.join(", ")}</small> : null}</td><td className="numeric">{part.quantity}</td><td>{part.condition === "G" ? "Г, гарантийная" : part.condition === "N" ? "Н, новая" : "Б, б/у"}</td></tr>;
              })}
            </tbody></table></div>
            : <div className="task-section__empty"><p>{canEditPartsNow ? "Запчасти не добавлены." : "Запчасти на этой задаче не использовались."}</p></div>}
          </section>
          <TaskStockDocuments refreshKey={`${task.status}:${reservations.map((item) => item.status).join(",")}`} taskId={task.id} />
        </> : null}
        {detailTab === "history" ? <section className="task-section" aria-label="История задачи"><TaskHistory journal={card.journal} /></section> : null}
        {detailTab === "props" ? <section aria-label="Свойства задачи" className="task-props task-props--tab">
          <header className="task-props__head"><h2>Свойства</h2>{canManageTask ? <Button onClick={() => { setFormError(null); setEditWorkTypes([...new Set([task.workTypeCode ?? card.workType?.code ?? "", ...(task.extraWorkTypeCodes ?? [])].filter(Boolean))]); setOverviewEditing(true); }} icon="edit" variant="secondary">Изменить</Button> : null}</header>
          <dl>
            <div><dt>Инженер</dt><dd>{card.engineer?.fullName ? <EntityLink target={card.engineer.id ? { kind: "engineer", id: card.engineer.id } : undefined}>{card.engineer.fullName}</EntityLink> : <span className="is-empty">Не назначен</span>}{canReassign ? <button className="text-button" disabled={busy || suggestions.length === 0} onClick={() => setAssignDialogOpen(true)} type="button">Сменить</button> : canAssign ? <button className="text-button" disabled={busy || suggestions.length === 0} onClick={() => setAssignDialogOpen(true)} type="button">Назначить</button> : null}</dd></div>
            <div><dt>Срок</dt><dd>{task.periodFrom || task.periodTo ? formatTaskDateRange(task.periodFrom, task.periodTo) : <span className="is-empty">Не указан</span>}</dd></div>
            <div><dt>Срочность</dt><dd>{task.priority === "urgent" ? "Срочная" : "Плановая"}</dd></div>
            <div><dt>Вид работ</dt><dd>{workTypeLabel}</dd></div>
            {task.callDate ? <div><dt>Дата вызова</dt><dd>{formatTaskDate(task.callDate)}</dd></div> : null}
            {task.visitDate ? <div><dt>Дата выезда</dt><dd>{formatTaskDate(task.visitDate)}</dd></div> : null}
            {task.workStartedAt || task.workFinishedAt ? <div><dt>Время работ</dt><dd>{task.workStartedAt && task.workFinishedAt ? `${companyDateTimeText(task.workStartedAt)} — ${companyDateTimeText(task.workFinishedAt)}` : task.workStartedAt ? `с ${companyDateTimeText(task.workStartedAt)}` : `до ${companyDateTimeText(task.workFinishedAt)}`}</dd></div> : null}
            {task.completedAt ? <div><dt>Окончание работ</dt><dd>{task.workFinishedAt ? companyDateTimeText(task.completedAt) : companyDateText(task.completedAt)}</dd></div> : null}
          </dl>
          <dl>
            <div><dt>Прибор</dt><dd>{card.equipment ? <><EntityLink target={{ kind: "equipment", id: card.equipment.id }}>{card.equipment.manufacturer} {card.equipment.model}</EntityLink><small>S/N {card.equipment.serialNumber}{card.equipment.statusName || card.equipment.status ? ` · ${card.equipment.statusName ?? card.equipment.status}` : ""}</small></> : <span className="is-empty">Не выбран</span>}</dd></div>
            {card.extraEquipment?.length || (canManageTask && card.equipment) ? <div><dt>Ещё приборы</dt><dd>{card.extraEquipment?.length ? <ul className="task-extra-equipment">{card.extraEquipment.map((device) => <li key={device.id}><EntityLink target={{ kind: "equipment", id: device.id }}>{device.manufacturer} {device.model}</EntityLink><small>S/N {device.serialNumber}</small></li>)}</ul> : <span className="is-empty">Нет</span>}{canManageTask && card.equipment ? <button className="text-button" disabled={busy} onClick={openDevicesEditing} type="button">{card.extraEquipment?.length ? "Изменить" : "Добавить"}</button> : null}</dd></div> : null}
            <div><dt>Площадка</dt><dd>{task.customer?.siteName ? <EntityLink target={task.siteId ? { kind: "site", id: task.siteId } : undefined}>{task.customer.siteName}</EntityLink> : <span className="is-empty">Не указана</span>}{task.customer?.address ? <small>{task.customer.address}</small> : null}</dd></div>
            {task.customer?.contactFullName || contactDetails ? <div><dt>Контакт</dt><dd>{task.customer?.contactFullName ?? ""}{contactDetails ? <small className="task-contact-links">{task.customer?.contactPhone ? <a href={`tel:${task.customer.contactPhone.replace(/[^\d+]/gu, "")}`}>{task.customer.contactPhone}</a> : null}{task.customer?.contactEmail ? <a href={`mailto:${task.customer.contactEmail}`}>{task.customer.contactEmail}</a> : null}</small> : null}</dd></div> : null}
            {task.initiator?.fullName || task.initiatorName ? <div><dt>Обратился</dt><dd>{task.initiator?.fullName ?? task.initiatorName}</dd></div> : null}
            {/* Менеджер-инициатор, подавший задачу со своего экрана (встреча 19.11: координатор видит, от кого задача). */}
            {task.initiatorUser ? <div><dt>Инициатор</dt><dd>{task.initiatorUser.fullName}</dd></div> : null}
            {(showFinance || canManageTask) && task.customer?.payerName ? <div><dt>Плательщик</dt><dd>{task.customer.payerName}</dd></div> : null}
            {showFinance && (task.contractNumber || task.contractId) ? <div><dt>Договор</dt><dd>{task.contractNumber ?? task.contractId}</dd></div> : null}
            {/* Связанные задачи и план ТО — во второй колонке, без третьей полупустой (UI/UX-разбор 19.11). */}
            {task.primaryTaskId ? <div><dt>Первичная</dt><dd><button className="text-button" onClick={() => void onOpenRelated(task.primaryTaskId!)} type="button">{task.primaryTaskNumber ?? task.primaryTaskId}</button></dd></div> : null}
            {task.continuationTaskId ? <div><dt>Продолжение</dt><dd><button className="text-button" onClick={() => void onOpenRelated(task.continuationTaskId!)} type="button">{task.continuationTaskNumber ?? task.continuationTaskId}</button></dd></div> : null}
            {task.isMaintenancePlan ? <div><dt>План ТО</dt><dd>Создана по плану</dd></div> : null}
          </dl>
          {/* 18.11: «Изменить» — справа сверху, «Отменить» — справа снизу, обе заметными кнопками. */}
          {canCancel ? <div className="task-props__foot"><Button disabled={busy} onClick={() => setActionDialog("cancel")} variant="danger">Отменить задачу</Button></div> : null}
        </section> : null}
      </div>
    </div>
    <DialogForm
      busy={busy}
      description="Эти данные попадут в акт и нужны, чтобы передать задачу на проверку."
      error={formError}
      key={`result-edit-${task.id}-${resultEditing ? "open" : "closed"}`}
      onChange={(event) => saveClosureDraft(task.id, closureDraftValues(new FormData(event.currentTarget)))}
      onOpenChange={setResultEditing}
      onSubmit={saveResult}
      open={resultEditing}
      size="lg"
      submitLabel="Сохранить результат"
      title="Результат работ"
    >
      {closureDraft ? <div className="form-hint" role="status">Здесь то, что вы набрали {companyDateTimeText(closureDraft.savedAt)} и не успели сохранить. Исправьте и сохраните, либо <button className="link-button" onClick={() => { clearClosureDraft(task.id); setResultEditing(false); }} type="button">начните заново</button>.</div> : null}
      <label className="field-wide">Причина вызова<AutoTextarea defaultValue={closureDraftValue(closureDraft, "callReason", task.callReason ?? "")} maxLength={2000} name="callReason" required rows={3} /></label>
      <label className="field-wide">Описание работ<AutoTextarea defaultValue={closureDraftValue(closureDraft, "workDescription", task.workDescription ?? "")} maxLength={4000} name="workDescription" required rows={4} /></label>
      <label className="field-wide">Рекомендации<AutoTextarea defaultValue={closureDraftValue(closureDraft, "recommendations", task.recommendations ?? "")} maxLength={2000} name="recommendations" rows={3} /></label>
      <label className="field-wide">Замечания пользователя<AutoTextarea defaultValue={closureDraftValue(closureDraft, "userRemarks", task.userRemarks ?? "")} maxLength={2000} name="userRemarks" rows={3} /></label>
      <label>Причина неисправности<Select defaultValue={closureDraftValue(closureDraft, "reasonCode", task.reasonCode ?? card.reason?.code ?? "")} name="reasonCode"><option value="">Не выбрана</option>{card.reason && !resultCatalogs.reasons.some((item) => (item.code ?? item.id) === card.reason?.code) ? <option value={card.reason.code}>{card.reason.name}</option> : null}{resultCatalogs.reasons.map((item) => <option key={item.id} value={item.code ?? item.id}>{item.name}</option>)}</Select></label>
      <label>Дата выезда<DatePicker defaultValue={closureDraftValue(closureDraft, "visitDate", task.visitDate ?? (isTaskEngineer ? todayIsoDate() : ""))} name="visitDate" /></label>
      <div className="result-times">
        <label>Начало работ<input autoComplete="off" defaultValue={closureDraftValue(closureDraft, "workStartTime", companyTime(task.workStartedAt))} inputMode="decimal" name="workStartTime" placeholder="чч:мм, например 9:30" /></label>
        <label>Окончание работ<input autoComplete="off" defaultValue={closureDraftValue(closureDraft, "workFinishTime", companyTime(task.workFinishedAt))} inputMode="decimal" name="workFinishTime" placeholder="чч:мм, например 13:15" /></label>
      </div>
      {/* Нижнюю границу браузеру не отдаём: он напишет отказ на своём языке, а наш — по-русски. */}
      {task.equipmentId ? <label>{card.extraEquipment?.length ? "Показание счётчика основного прибора" : "Показание счётчика"}<input defaultValue={closureDraftValue(closureDraft, "meterReading", task.meterReading === undefined || task.meterReading === null ? "" : String(task.meterReading))} inputMode="decimal" min="0" name="meterReading" placeholder={card.equipment?.lastMeterReading === undefined ? "Если есть на приборе" : `Не меньше ${formatMeterReading(card.equipment.lastMeterReading)}`} step="any" title={card.equipment?.lastMeterReading === undefined ? undefined : `Последнее показание прибора ${formatMeterReading(card.equipment.lastMeterReading)}: счётчик только растёт`} type="number" /></label> : null}
      {hoursRequired ? <label>Часы работы<input defaultValue={closureDraftValue(closureDraft, "hours", task.hours === undefined || task.hours === null ? "" : String(task.hours))} inputMode="decimal" min="0.25" name="hours" required step="0.25" type="number" /></label> : null}
      <ResultReservationChecks hasEquipment={Boolean(task.equipmentId)} reservations={reservations} />
      <fieldset className="field-wide result-checks"><legend>Отметки акта</legend>
      <label className="field-check"><input defaultChecked={closureDraftChecked(closureDraft, "workCompleted", task.workCompleted ?? card.closure?.workCompleted === true)} name="workCompleted" type="checkbox" /><span>Работы выполнены полностью</span></label>
      <label className="field-check"><input defaultChecked={closureDraftChecked(closureDraft, "apparatusApproved", task.apparatusApproved ?? card.closure?.apparatusApproved === true)} name="apparatusApproved" type="checkbox" /><span>Аппарат исправен и допущен</span></label>
      <label className="field-check"><input defaultChecked={closureDraftChecked(closureDraft, "customerHasNoClaims", task.customerHasNoClaims ?? card.closure?.customerHasNoClaims === true)} name="customerHasNoClaims" type="checkbox" /><span>Заказчик претензий не имеет</span></label>
      <label className="field-check"><input defaultChecked={closureDraftChecked(closureDraft, "continuedInPrimary", task.continuedInPrimary === true)} name="continuedInPrimary" type="checkbox" /><span>Продолжение первичной заявки</span></label>
      </fieldset>
      <FileDropField accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hint={hasActPhoto ? "Фото акта уже есть, можно заменить новым" : "Обязательно для передачи на проверку: JPEG, PNG, WebP или HEIC"} name="actPhoto" title="Фото подписанного акта" />
      <FileDropField accept="image/*,video/*" emptyTitle="Перетащите фото и видео сюда" hint={`Нужно минимум ${MIN_CLOSURE_PHOTOS} фото с выезда, всего до 10 фото и 2 видео на задачу (уже есть ${photoCount} фото и ${videoCount} видео). Можно выбрать сразу несколько.`} multiple name="fieldMedia" title="Фото и видео с выезда" />
    </DialogForm>
    {partsEditing ? <Dialog footer={<><Button disabled={busy} onClick={() => setPartsEditing(false)} variant="secondary">Отмена</Button><Button busy={busy} form="task-parts-editor-form" type="submit">Сохранить позиции</Button></>} onOpenChange={setPartsEditing} open={partsEditing} size="lg" title="Использованные запчасти"><form className="task-parts-editor" id="task-parts-editor-form" onSubmit={(event) => void saveParts(event)}><div className="task-parts-editor__head"><span>Артикул</span><span>Наименование</span><span>Количество</span><span>Г/Н/Б</span><span /></div>{partDrafts.map((part, index) => <div className="task-parts-editor__row" key={part.key}><input aria-label={`Артикул позиции ${index + 1}`} onChange={(event) => updatePartDraft(index, { articleNumber: event.target.value })} required value={part.articleNumber} /><input aria-label={`Наименование позиции ${index + 1}`} onChange={(event) => updatePartDraft(index, { name: event.target.value })} required value={part.name} /><input aria-label={`Количество позиции ${index + 1}`} inputMode="decimal" min="0.001" onChange={(event) => updatePartDraft(index, { quantity: event.target.value })} required step="0.001" type="number" value={part.quantity} /><Select aria-label={`Состояние позиции ${index + 1}`} onChange={(event) => updatePartDraft(index, { condition: event.target.value as TaskPartPosition["condition"] })} value={part.condition}><option value="G">Г · гарантийная</option><option value="N">Н · новая</option><option value="B">Б · б/у</option></Select><button aria-label={`Удалить позицию ${index + 1}`} className="task-parts-editor__remove" onClick={() => setPartDrafts((current) => current.filter((_, partIndex) => partIndex !== index))} type="button">×</button></div>)}{partDrafts.length === 0 ? <p className="muted">Добавьте хотя бы одну позицию или сохраните пустой список.</p> : null}<button className="task-parts-add" onClick={addPartDraft} type="button">+ Добавить позицию</button></form></Dialog> : null}
    <DialogForm busy={busy} description="Изменятся название, вид работ, гарантия, срочность и даты заявки." error={formError} key={`overview-edit-${task.id}-${overviewEditing ? "open" : "closed"}`} onOpenChange={setOverviewEditing} onSubmit={saveOverview} open={overviewEditing} size="lg" submitLabel="Сохранить изменения" title="Основные параметры задачи"><label className="field-wide">Название<input defaultValue={task.title} maxLength={200} name="title" required /></label><WorkTypesPicker onChange={setEditWorkTypes} options={workTypes.filter((item) => item.isActive).map((item) => ({ value: item.code ?? item.id, label: item.name }))} value={editWorkTypes} /><label>Гарантия<Select defaultValue={task.workModifier ?? ""} name="workModifier"><option value="">Не гарантия</option><option value="G">Гарантийный случай</option><option value="N">Вина клиента (неправильная эксплуатация)</option></Select></label><label className="task-priority-check"><input defaultChecked={task.priority === "urgent"} name="urgent" type="checkbox" value="on" /><span className="task-priority-check__text"><strong>Срочная</strong><small>Реакция до 24 ч · иначе плановая</small></span></label><div className="dialog-form-row-3"><label>Дата вызова<DatePicker defaultValue={task.callDate?.slice(0, 10)} max={companyToday()} maxMessage="Заявка не могла поступить позже сегодняшнего дня" name="callDate" required /></label><label>Период с<DatePicker defaultValue={task.periodFrom?.slice(0, 10)} name="periodFrom" required /></label><label>Период по<DatePicker defaultValue={task.periodTo?.slice(0, 10)} name="periodTo" required /></label></div><label>Дата выезда<DatePicker defaultValue={task.visitDate?.slice(0, 10)} name="visitDate" /></label></DialogForm>
    {card.equipment ? <InstallationMaintenanceDialog devices={[card.equipment, ...(card.extraEquipment ?? [])]} installedOn={task.visitDate || companyToday()} onOpenChange={setInstallationOpen} open={installationOpen} /> : null}
    <DialogForm busy={busy} description="Основной прибор задаёт площадку, плательщика, счётчик и план ТО. Здесь — остальные приборы этого обращения." error={formError} key={`devices-edit-${task.id}-${devicesEditing ? "open" : "closed"}`} onOpenChange={(open) => { setDevicesEditing(open); if (!open) setAddingDevice(false); }} onSubmit={saveDevices} open={devicesEditing} size="lg" submitLabel="Сохранить приборы" title="Приборы задачи">
      {card.equipment ? <div className="equipment-picker field-wide"><span className="equipment-picker__label">Основной прибор</span><p className="equipment-picker__result"><strong>{card.equipment.manufacturer} {card.equipment.model}</strong><span>S/N {card.equipment.serialNumber} · {card.equipment.site ?? "площадка не указана"}</span></p></div> : null}
      <ExtraEquipmentPicker adding={addingDevice} mainId={card.equipment?.id ?? ""} onAdding={setAddingDevice} onChange={setEditDevices} selected={editDevices} />
    </DialogForm>
    <DialogForm busy={busy} danger={actionDialog === "cancel"} description={actionDialog === "cancel" ? "Задача будет отменена. Укажите причину — она попадёт в журнал." : "Заявка вернётся инженеру. Напишите, что нужно доработать."} onOpenChange={(open) => { if (!open) setActionDialog(null); }} onSubmit={async (event) => { event.preventDefault(); const comment = String(new FormData(event.currentTarget).get("comment") ?? ""); if (actionDialog && await perform(actionDialog, comment)) setActionDialog(null); }} open={actionDialog !== null} submitLabel={actionDialog === "cancel" ? "Отменить задачу" : "Вернуть инженеру"} title={actionDialog === "cancel" ? "Отмена задачи" : "Возврат на доработку"}><label className="field-wide">{actionDialog === "cancel" ? "Причина отмены" : "Что нужно доработать"}<AutoTextarea autoFocus maxLength={1000} name="comment" required rows={4} /></label></DialogForm>
    <Dialog
      busy={busy}
      describeHidden
      description="Подсказка показывает компетенции по прибору и занятость в дни задачи. Ничего не запрещает: выбор за вами."
      footer={<>
        <Button disabled={busy} onClick={() => setAssignDialogOpen(false)} variant="secondary">Отмена</Button>
        <Button busy={busy} disabled={!engineerId} onClick={() => void perform("assign")}>Назначить</Button>
      </>}
      onOpenChange={setAssignDialogOpen}
      open={assignDialogOpen}
      title={canReassign ? "Смена инженера" : "Выбор инженера"}
    >
      {/* Один список и здесь, и в окне календаря: занятость считается на период задачи. */}
      <EngineerPicker items={suggestions} onChange={setEngineerId} value={engineerId} />
    </Dialog>
  </>;
}

interface TaskRegistryFilters {
  readonly search: string;
  readonly status: string;
  readonly engineerId: string;
  readonly siteId: string;
  readonly workTypeCode: string;
  readonly priority: string;
  /** «G» гарантийные, «N» вина клиента, «none» не гарантия, пусто — все. */
  readonly guarantee: string;
  /**
   * Отбор из отчёта — его нет в панели фильтров, поэтому над списком пишется, откуда
   * он и как сбросить. День создания, а не срок: так заявки считает отчёт.
   */
  readonly drillTitle: string;
  readonly createdFrom: string;
  readonly createdTo: string;
  readonly openOnly: boolean;
  readonly reasonCode: string;
  readonly equipmentId: string;
  readonly periodFrom: string;
  readonly periodTo: string;
  readonly overdue: boolean;
  /**
   * «Откуда задача»: из плана ТО, разовая или от менеджеров-инициаторов (фильтр «Откуда», встреча 19.11;
   * тот же отбор приходит из разреза отчёта).
   */
  readonly maintenancePlan: "" | "plan" | "single";
  readonly sort: "deadline_asc" | "deadline_desc" | "updated_asc" | "updated_desc";
}

const EMPTY_TASK_FILTERS: TaskRegistryFilters = { search: "", status: "", engineerId: "", siteId: "", workTypeCode: "", priority: "", guarantee: "", drillTitle: "", createdFrom: "", createdTo: "", openOnly: false, reasonCode: "", equipmentId: "", periodFrom: "", periodTo: "", overdue: false, maintenancePlan: "", sort: "updated_desc" };

/** Отборы, кроме этапа, просрочки и сортировки: с ними счётчик плашки не подсвечивается. */
function hasOtherTaskFilters(filters: TaskRegistryFilters): boolean {
  return Boolean(filters.search || filters.engineerId || filters.siteId || filters.workTypeCode || filters.priority
    || filters.guarantee || filters.periodFrom || filters.periodTo || filters.drillTitle || filters.createdFrom
    || filters.createdTo || filters.openOnly || filters.reasonCode || filters.equipmentId || filters.maintenancePlan);
}

/**
 * Плашка «Требуют внимания» (ТЗ, блок 1): новые, просроченные, на проверке. Нажатие открывает
 * список этих задач, повторное — снимает отбор.
 */
function TaskAttentionStrip({ applied, counts, onPick }: {
  readonly applied: TaskRegistryFilters;
  readonly counts: TaskAttentionCounts;
  readonly onPick: (key: TaskAttentionKey, active: boolean) => void;
}) {
  const items = taskAttentionItems(counts, { status: applied.status, overdue: applied.overdue, otherFilters: hasOtherTaskFilters(applied) });
  return (
    <section aria-label="Требуют внимания" className="task-attention">
      <span className="task-attention__title">Требуют внимания</span>
      <div className="task-attention__items">
        {items.map((item) => (
          <button
            aria-label={item.ariaLabel}
            aria-pressed={item.active}
            className={`task-attention__item task-attention__item--${item.key}${item.active ? " task-attention__item--on" : ""}${item.count === 0 ? " task-attention__item--zero" : ""}`}
            key={item.key}
            onClick={() => onPick(item.key, item.active)}
            type="button"
          >
            <i aria-hidden="true" />
            <span>{item.label}</span>
            <strong>{item.count}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Отбор задач для запроса: одно место на список, доску и выгрузку, чтобы они не расходились. */
function taskPageQuery(filters: TaskRegistryFilters) {
  return {
    ...(filters.search ? { search: filters.search } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.engineerId ? { engineerId: filters.engineerId } : {}),
    ...(filters.siteId ? { siteId: filters.siteId } : {}),
    ...(filters.equipmentId ? { equipmentId: filters.equipmentId } : {}),
    ...(filters.workTypeCode ? { workTypeCode: filters.workTypeCode } : {}),
    ...(filters.priority ? { priority: filters.priority as "urgent" | "planned" } : {}),
    ...(filters.guarantee ? { guarantee: filters.guarantee as "G" | "N" | "none" } : {}),
    ...(filters.reasonCode ? { reasonCode: filters.reasonCode } : {}),
    ...(filters.createdFrom ? { createdFrom: filters.createdFrom } : {}),
    ...(filters.createdTo ? { createdTo: filters.createdTo } : {}),
    ...(filters.openOnly ? { openOnly: true } : {}),
    ...(filters.periodFrom ? { periodFrom: filters.periodFrom } : {}),
    ...(filters.periodTo ? { periodTo: filters.periodTo } : {}),
    ...(filters.overdue ? { overdue: true } : {}),
    ...(filters.maintenancePlan ? { maintenancePlan: filters.maintenancePlan === "plan" } : {}),
    sort: filters.sort
  };
}

/** Переход из отчёта превращается в обычный отбор списка задач. */
function drillFilters(drill: TaskDrillDown): TaskRegistryFilters {
  return {
    ...EMPTY_TASK_FILTERS,
    drillTitle: drill.title,
    createdFrom: drill.createdFrom,
    createdTo: drill.createdTo,
    status: drill.status ?? "",
    overdue: drill.overdue === true,
    openOnly: drill.openOnly === true,
    workTypeCode: drill.workTypeCode ?? "",
    guarantee: drill.guarantee ?? "",
    reasonCode: drill.reasonCode ?? "",
    equipmentId: drill.equipmentId ?? "",
    siteId: drill.siteId ?? "",
    engineerId: drill.engineerId ?? "",
    maintenancePlan: drill.maintenancePlan === undefined ? "" : drill.maintenancePlan ? "plan" : "single"
  };
}

const mailStatusLabels: Readonly<Record<MailInboxRecord["status"], string>> = {
  pending: "Новое", parsed: "Распознано", converted: "Создана задача", ignored: "Не требует работы",
  failed: "Ошибка разбора", reply: "Ответ по задаче"
};

function mailRecognized(mail: MailInboxRecord): string {
  return [mail.client, mail.equipmentLabel ?? mail.equipmentName].filter(Boolean).join(" · ");
}

/** Комментарий задачи из письма: суть и контакт для обратной связи. */
function mailCommentDraft(mail: MailInboxRecord): string {
  const contact = [mail.contactName, mail.contactPhone].filter(Boolean).join(", ");
  return [
    mail.description,
    mail.client ? `Клиент: ${mail.client}` : undefined,
    contact ? `Контакт: ${contact}` : undefined,
    mail.equipmentSerial && !mail.equipmentFound ? `S/N из письма: ${mail.equipmentSerial} (нет в базе)` : undefined,
    `Из письма ${mail.sender}`
  ].filter(Boolean).join("\n").slice(0, 2000);
}

/** Текст письма и что из него распознано: рядом с формой, чтобы сверить. */
function MailSourcePanel({ mail }: { readonly mail: MailInboxRecord }) {
  const facts: Array<[string, string | undefined]> = [
    ["Отправитель", mail.sender],
    ["Клиент", mail.client],
    ["Контакт", [mail.contactName, mail.contactPhone].filter(Boolean).join(", ") || undefined],
    ["Оборудование", mail.equipmentName],
    ["S/N", mail.equipmentSerial ? `${mail.equipmentSerial}${mail.equipmentFound ? " (прибор найден)" : " (такого прибора нет в базе)"}` : undefined]
  ];
  const files = mail.attachments?.length ?? 0;
  return <section className="mail-source field-wide" aria-label="Письмо клиента">
    {mail.lowConfidence || mail.status === "failed" ? <p className="mail-source__warning" role="status">Письмо распознано неуверенно: поля оставлены пустыми, заполните их по тексту письма.</p> : null}
    <dl className="mail-source__facts">{facts.filter(([, value]) => value).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    <details open={Boolean(mail.lowConfidence) || mail.status === "failed"}>
      <summary>Текст письма{files ? ` · вложений: ${files} (перейдут в задачу)` : ""}</summary>
      <pre className="mail-source__body">{mail.body || "Текст письма пустой"}</pre>
    </details>
  </section>;
}

function MailInboxTab({ onCreateTask, onOpenTask }: { readonly onCreateTask: (mail: MailInboxRecord) => void; readonly onOpenTask: (taskId: string) => void }) {
  const { pageSize, pageSizeRef, setPageSize } = usePageSize("mail");
  const [items, setItems] = useState<readonly MailInboxRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [filters, setFilters] = useState({ search: "", status: "" });
  const [loading, setLoading] = useState(true);
  const [ignoreTarget, setIgnoreTarget] = useState<MailInboxRecord | null>(null);
  // Вкладки (встреча 18.11): главная — письма, похожие на заявки; весь ящик — отдельно.
  const [box, setBox] = useState<MailBox>("potential");
  const boxRef = useRef<MailBox>("potential");
  const [counts, setCounts] = useState<Readonly<Record<MailBox, number>> | null>(null);
  const reload = async (nextFilters = filters, nextPage = pageIndex, nextBox = boxRef.current) => {
    setLoading(true);
    try {
      const [page] = await Promise.all([
        m2Api.mailInbox({ ...nextFilters, ...(nextBox === "all" ? {} : { status: "" }), box: nextBox, limit: pageSizeRef.current, offset: registryPageOffset(nextPage, pageSizeRef.current) }),
        m2Api.mailBoxCounts().then(setCounts).catch(() => undefined)
      ]);
      setItems(page.items); setTotal(page.total);
    } catch (loadError) {
      toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить письма", { title: "Письма не загрузились" });
    } finally { setLoading(false); }
  };
  useEffect(() => { void reload({ search: "", status: "" }, 0); }, []);
  const apply = async () => { setPageIndex(0); await reload(filters, 0); };
  // «Ответ по задаче» — не новая заявка: внимания координатора он не требует, задача уже есть.
  const statusTone = (status: MailInboxRecord["status"]): StatusTone => status === "converted" ? "success" : status === "failed" ? "danger" : status === "ignored" ? "neutral" : status === "parsed" || status === "reply" ? "info" : "warning";
  // Клик по строке открывает письмо: окно задачи из письма с его текстом, а у обработанного письма саму задачу.
  // Письмо «Не требует работы» не открывается: задачу из него не связать с письмом, сначала «Вернуть в работу».
  const mailOpens = (mail: MailInboxRecord) => Boolean(mail.taskId) || mail.status !== "ignored";
  const openMailRow = (event: React.MouseEvent<HTMLTableRowElement>, mail: MailInboxRecord) => {
    if (!mailOpens(mail)) return;
    if (event.target instanceof Element && event.target.closest("button, a, input, select, textarea, label")) return;
    if (window.getSelection()?.toString()) return;
    if (mail.taskId) onOpenTask(mail.taskId);
    else onCreateTask(mail);
  };
  const changeBox = (next: MailBox) => {
    if (next === box) return;
    boxRef.current = next;
    setBox(next);
    setPageIndex(0);
    void reload(filters, 0, next);
  };
  const boxInfo = MAIL_BOXES.find((item) => item.value === box) ?? MAIL_BOXES[0]!;
  return <>
    <div aria-label="Какие письма показать" className="mail-boxes" role="tablist">
      {MAIL_BOXES.map((item) => <button aria-selected={box === item.value} className={`mail-boxes__tab${box === item.value ? " is-active" : ""}`} key={item.value} onClick={() => changeBox(item.value)} role="tab" type="button">
        {item.label}{counts ? <span className="mail-boxes__count">{counts[item.value]}</span> : null}
      </button>)}
    </div>
    <FilterBar loading={loading} onReset={() => { const reset = { search: "", status: "" }; setFilters(reset); setPageIndex(0); void reload(reset, 0); }} onSubmit={apply}><label className="filter-field--search">Поиск<input onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Отправитель или тема" type="search" value={filters.search} /></label>{box === "all" ? <MultiSelect label="Статус" onChange={(next) => setFilters((current) => ({ ...current, status: joinFilterValues(next) }))} options={Object.entries(mailStatusLabels).map(([value, label]) => ({ value, label }))} value={filterValues(filters.status)} /> : null}</FilterBar>
    <DataTableShell label={boxInfo.label}>{loading && items.length === 0 ? <ResourceState description="Подождите, входящие сейчас появятся." status="loading" title="Загружаем письма" /> : items.length === 0 ? <ResourceState description={filters.search || filters.status ? "Измените поиск или сбросьте фильтры." : box === "potential" ? "Новые письма с заявками появятся здесь. Можно создать задачу вручную." : boxInfo.hint} status={filters.search || filters.status ? "filtered-empty" : "empty"} title={filters.search || filters.status ? "Писем по этим условиям нет" : box === "potential" ? "Новых заявок в почте нет" : "Здесь писем нет"} /> : <div className="table-scroll table-cards table-cards--960"><table className="data-table"><thead><tr><th>Получено</th><th>Отправитель</th><th>Тема</th><th>Что распознано</th><th>Статус</th><th><span className="sr-only">Действия</span></th></tr></thead><tbody>{items.map((mail) => <tr className={mailOpens(mail) ? "data-table__selectable" : undefined} key={mail.id} onClick={(event) => openMailRow(event, mail)}><td className="mail-received" data-label="Получено">{(() => { const received = mailReceivedParts(mail.receivedAt); return <><strong>{received.day}</strong><small>{received.time}</small></>; })()}</td><td data-label="Отправитель">{mail.sender}</td><td className="cell-wide" data-label="Тема"><strong>{mail.subject || "Без темы"}</strong></td><td className="cell-wide" data-label="Что распознано"><div className="mail-recognized">{mailRecognized(mail) ? <strong>{mailRecognized(mail)}</strong> : null}{mail.equipmentSerial ? <span>S/N {mail.equipmentSerial} <StatusBadge tone={mail.equipmentFound ? "success" : "warning"}>{mail.equipmentFound ? "прибор найден" : "нет в базе"}</StatusBadge></span> : null}<ClampedText className="mail-recognized__summary" text={mail.description ?? mail.summary ?? (mail.status === "pending" ? "Письмо ещё разбирается" : "—")} />{mail.confidence !== undefined && mail.status !== "pending" && mail.status !== "reply" && !mail.notRequest ? <small className="mail-confidence">уверенность {Math.round(mail.confidence * 100)}%</small> : null}</div></td><td data-label="Статус"><StatusBadge tone={mail.notRequest && mail.status !== "converted" && mail.status !== "reply" ? "neutral" : statusTone(mail.status)}>{mail.notRequest && (mail.status === "parsed" || mail.status === "pending" || mail.status === "failed") ? "Не заявка" : mailStatusLabels[mail.status]}</StatusBadge>{mail.notRequest && mail.notRequestReason && mail.status !== "converted" ? <small className="mail-autoreply">{mail.notRequestReason}</small> : null}{mail.status === "converted" ? <small className="mail-autoreply">{mail.autoreplyError ? `Автоответ не ушёл: ${mail.autoreplyError}` : mail.autoreplySent ? "Автоответ отправлен" : "Автоответ в очереди"}</small> : null}</td><td className="cell-wide"><div className="table-actions mail-actions">{mail.taskId ? <Button className="button--compact" onClick={() => onOpenTask(mail.taskId!)} variant="secondary">Открыть задачу</Button> : mail.notRequest && mail.status !== "ignored" ? <><Button className="button--compact" onClick={() => void m2Api.markMailAsRequest(mail.id).then(() => { toast.success("Письмо в потенциальных задачах"); return reload(); }).catch((markError: unknown) => toast.error(markError instanceof Error ? markError.message : "Не получилось вернуть письмо"))} variant="secondary">Это заявка</Button><Button className="button--compact" onClick={() => onCreateTask(mail)} variant="ghost">Создать задачу</Button></> : mail.status !== "ignored" ? <><Button className="button--compact" onClick={() => onCreateTask(mail)} variant="secondary">Создать задачу</Button><Button className="button--compact" onClick={() => setIgnoreTarget(mail)} variant="ghost">Не требует работы</Button></> : <Button className="button--compact" onClick={() => void m2Api.updateMailInbox(mail.id, { status: mail.wasParsed ? "parsed" : "pending" }).then(() => reload())} variant="ghost">Вернуть в работу</Button>}</div></td></tr>)}</tbody></table></div>}<RegistryPagination ariaLabel="Страницы входящих писем" onPageChange={(next) => { setPageIndex(next); void reload(filters, next); }} onPageSizeChange={(size) => { setPageSize(size); setPageIndex(0); void reload(filters, 0); }} alwaysShow pageIndex={pageIndex} pageSize={pageSize} total={total} /></DataTableShell>
    <ConfirmationDialog confirmLabel="Не требует работы" description={ignoreTarget ? <>Письмо «{ignoreTarget.subject || "Без темы"}» останется в журнале. Его можно будет вернуть в работу.</> : null} onConfirm={async () => { if (!ignoreTarget) return; await m2Api.updateMailInbox(ignoreTarget.id, { status: "ignored" }); await reload(); }} onOpenChange={(open) => { if (!open) setIgnoreTarget(null); }} open={Boolean(ignoreTarget)} title="Письмо не требует работы?" />
  </>;
}

/** Экран на время загрузки карточки: сразу видно, какая задача открывается. */
function TaskCardLoading({ task, onBack, backLabel = "К задачам" }: { readonly task?: { readonly number?: string; readonly title?: string }; readonly onBack: () => void; readonly backLabel?: string }) {
  // Тот же каркас, что у открытой карточки: при загрузке ничего не перескакивает.
  return <div aria-busy="true" className="task-card-loading" role="status">
    <EntityDetailToolbar backLabel={backLabel} onBack={onBack} />
    <EntityDetailHeader description={task?.number ?? ""} title={task?.title ?? "Открываем задачу…"} />
    <span className="sr-only">Открываем задачу</span>
    <div className="task-card-loading__bar"><Skeleton className="skeleton-line skeleton-line--w60" /><Skeleton className="skeleton-line skeleton-line--w30" /></div>
    <div className="task-card-loading__grid">{[0, 1, 2, 3, 4, 5].map((item) => <Skeleton className="task-card-loading__tile" key={item} />)}</div>
  </div>;
}

/** Ручной порядок карточек есть во всех колонках, кроме закрытых и отменённых: там по дате. */
function boardOrderFor(status: string): boolean {
  return status !== "closed" && status !== "cancelled";
}

async function saveBoardPositions(status: string, positions: readonly BoardPosition[]): Promise<void> {
  await m2Api.setTaskBoardPositions(status, positions);
}

/**
 * Перенос задачи на доске. На проверку задача уходит, только если результат заполнен,
 * как и по кнопке «Передать на проверку» в карточке; иначе ошибка с тем, что заполнить.
 * Ошибки показывает сама доска.
 */
async function moveTaskOnBoard(id: string, status: string): Promise<void> {
  if (status === "under_review") {
    const readiness = await m2Api.taskReviewReadiness(id);
    if (!readiness.hasClosure) throw new Error("Сначала заполните результат работ и загрузите фото акта в карточке задачи");
    if (!readiness.resultFilled) throw new Error("Сначала заполните в карточке задачи причину вызова и описание работ");
    if (readiness.photoCount < MIN_CLOSURE_PHOTOS) {
      throw new Error(`Для проверки нужно минимум ${MIN_CLOSURE_PHOTOS} фото с выезда, сейчас ${readiness.photoCount}. Загрузите их в карточке задачи`);
    }
  }
  await m2Api.transitionTask(id, status);
}

function CoordinatorTasks({ initialTaskId, initialDrill, onTaskRouteChange, onReturnToEquipment }: {
  /** Пришли из отчёта по цифре или полосе разреза: список сразу с этим отбором. */
  readonly initialDrill?: TaskDrillDown | undefined;
  /** Задачу открыли из паспорта прибора: «назад» возвращает в паспорт. */
  readonly onReturnToEquipment?: () => void;
  readonly initialTaskId: string | undefined;
  readonly onTaskRouteChange: (taskId?: string, replace?: boolean) => void;
}) {
  // Сколько задач на странице списка, выбирает пользователь (10, 50, 100, 200).
  const { pageSize, pageSizeRef, setPageSize } = usePageSize("tasks");
  const [tasks, setTasks] = useState<readonly TaskApiRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [equipment, setEquipment] = useState<readonly EquipmentApiRecord[]>([]);
  const [sites, setSites] = useState<readonly SiteOption[]>([]);
  const [siteNames, setSiteNames] = useState<readonly { readonly id: string; readonly name: string }[]>([]);
  const [formDataState, setFormDataState] = useState<"idle" | "loading" | "ready">("idle");
  const formDataPromise = useRef<Promise<void> | null>(null);
  const [listLoaded, setListLoaded] = useState(false);
  const [boardRefresh, setBoardRefresh] = useState(0);
  // Плашка «Требуют внимания»: числа по всем задачам, обновляются вместе с доской и списком.
  const [attention, setAttention] = useState<TaskAttentionCounts | null>(null);
  useEffect(() => {
    let alive = true;
    void m2Api.taskAttention().then((counts) => { if (alive) setAttention(counts); }).catch(() => undefined);
    return () => { alive = false; };
  }, [boardRefresh]);
  const [workTypes, setWorkTypes] = useState<readonly ReferenceCatalogValue[]>([]);
  const [taskStatuses, setTaskStatuses] = useState<readonly ReferenceCatalogValue[]>([]);
  const [engineers, setEngineers] = useState<readonly { readonly id: string; readonly fullName: string }[]>([]);
  // Из отчёта тоже открывается доска (17.11): отбор применяется ко всем колонкам. Закрытые
  // показываем сразу — отчёт считает и их, иначе число на плашке и на доске разойдётся.
  const [registryView, setRegistryView] = useState<"board" | "list" | "mail">("board");
  const [showCompletedBoard, setShowCompletedBoard] = useState(Boolean(initialDrill && !initialDrill.openOnly && !initialDrill.overdue));
  const [loading, setLoading] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskCard, setTaskCard] = useState<TaskCardResponse | null>(null);
  const [filters, setFilters] = useState<TaskRegistryFilters>(() => initialDrill ? drillFilters(initialDrill) : EMPTY_TASK_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<TaskRegistryFilters>(() => initialDrill ? drillFilters(initialDrill) : EMPTY_TASK_FILTERS);
  const [selectedTaskIds, setSelectedTaskIds] = useState<ReadonlySet<string>>(new Set());
  const [bulkEngineerId, setBulkEngineerId] = useState("");
  const [bulkPeriodFrom, setBulkPeriodFrom] = useState("");
  const [bulkPeriodTo, setBulkPeriodTo] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [mailDraft, setMailDraft] = useState<MailInboxRecord | null>(null);
  // Задачу открыли из раздела «Письма»: карточка сразу показывает переписку с клиентом.
  const [openOnMailTab, setOpenOnMailTab] = useState(false);
  const [mailEquipment, setMailEquipment] = useState<EquipmentApiRecord | undefined>(undefined);
  const [mailRefresh, setMailRefresh] = useState(0);
  const [canAssignEngineer, setCanAssignEngineer] = useState(false);
  // Задачу без инженера перенесли на доске в «Назначена»: окно выбора инженера прямо на доске.
  const [boardAssign, setBoardAssign] = useState<{ readonly task: TaskApiRecord; readonly resolve: (assigned: boolean) => void } | null>(null);
  const [boardAssignEngineer, setBoardAssignEngineer] = useState("");
  const [boardAssignBusy, setBoardAssignBusy] = useState(false);
  const [boardAssignError, setBoardAssignError] = useState<string | null>(null);
  // Тот же список, что в карточке задачи: компетенции, занятость в дни задачи и поиск, когда инженеров много.
  const [boardSuggestions, setBoardSuggestions] = useState<readonly AssignmentSuggestionRecord[]>([]);
  const [boardSuggestionsState, setBoardSuggestionsState] = useState<"loading" | "ready">("ready");
  const assignFromBoard = (task: TaskApiRecord) => new Promise<boolean>((resolve) => {
    setBoardAssignEngineer("");
    setBoardAssignError(null);
    setBoardSuggestions([]);
    setBoardSuggestionsState("loading");
    setBoardAssign({ task, resolve });
    void m2Api.taskCard(task.id)
      .then((card) => m2Api.taskAssignmentSuggestions(task.id, card.equipment?.manufacturer ?? "", card.equipment?.model, { periodFrom: card.task.periodFrom, periodTo: card.task.periodTo, visitDate: card.task.visitDate }))
      .then((items) => setBoardSuggestions(rankAssignmentCandidates(items)))
      // Подсказка не загрузилась — выбираем из простого списка инженеров.
      .catch(() => setBoardSuggestions(engineers.map((engineer) => ({ engineerId: engineer.id, fullName: engineer.fullName, isAvailable: true, previouslyWorkedWithEquipment: false }))))
      .finally(() => setBoardSuggestionsState("ready"));
  });
  const cancelBoardAssign = () => {
    const pending = boardAssign;
    setBoardAssign(null);
    pending?.resolve(false);
  };
  const submitBoardAssign = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const pending = boardAssign;
    if (!pending) return;
    if (!boardAssignEngineer) { setBoardAssignError("Выберите инженера"); return; }
    setBoardAssignBusy(true);
    setBoardAssignError(null);
    try {
      await m2Api.assignTask(pending.task.id, boardAssignEngineer);
      const name = engineers.find((engineer) => engineer.id === boardAssignEngineer)?.fullName;
      toast.success(name ? `${pending.task.number}: назначен ${name}` : `${pending.task.number}: инженер назначен`);
      setBoardAssign(null);
      pending.resolve(true);
    } catch (assignError) {
      setBoardAssignError(assignError instanceof Error ? assignError.message : "Не получилось назначить инженера");
    } finally {
      setBoardAssignBusy(false);
    }
  };
  const [exporting, setExporting] = useState(false);
  useEffect(() => { void m2Api.hasPermission("tasks.assign").then(setCanAssignEngineer).catch(() => setCanAssignEngineer(false)); }, []);
  // Порядок карточек общий для всех: расставляет тот, кто может менять задачи (координатор, руководитель).
  const [canArrangeBoard, setCanArrangeBoard] = useState(false);
  useEffect(() => { void m2Api.hasPermission("tasks.write").then(setCanArrangeBoard).catch(() => setCanArrangeBoard(false)); }, []);
  const reloadTasks = async (currentFilters = appliedFilters, targetPageIndex = pageIndex) => {
    setLoading(true);
    try {
      const page = await m2Api.tasksPage({
        ...taskPageQuery(currentFilters),
        limit: pageSizeRef.current, offset: registryPageOffset(targetPageIndex, pageSizeRef.current)
      });
      // Задач стало меньше, а мы на странице за концом списка: открываем последнюю настоящую.
      const lastPage = Math.max(0, Math.ceil(page.total / pageSizeRef.current) - 1);
      if (page.items.length === 0 && page.total > 0 && lastPage < targetPageIndex) {
        setPageIndex(lastPage);
        return reloadTasks(currentFilters, lastPage);
      }
      setTasks(page.items); setTotal(page.total);
    } finally {
      // И при ошибке: вместо бесконечного индикатора — пустой список и сообщение об ошибке.
      setListLoaded(true);
      setLoading(false);
    }
  };
  // Полные справочники приборов и площадок нужны только форме создания задачи:
  // грузим их при её открытии, а не при каждом заходе в «Задачи».
  const ensureFormData = (): Promise<void> => {
    if (formDataPromise.current) return formDataPromise.current;
    setFormDataState("loading");
    // Приборы форма грузит сама, когда открываешь выбор прибора; здесь нужны только площадки с контактами.
    const promise = m2Api.listSites()
      .then((loadedSites) => { setSites(loadedSites); setFormDataState("ready"); })
      .catch((loadError: unknown) => { formDataPromise.current = null; setFormDataState("idle"); throw loadError; });
    formDataPromise.current = promise;
    return promise;
  };
  const openCreationForm = async () => {
    try { await ensureFormData(); setFormOpen(true); }
    catch (loadError) { setMailDraft(null); toast.error(loadError instanceof Error ? loadError.message : "Не получилось открыть форму создания задачи"); }
  };
  // После изменений обновляем то, что на экране: колонки доски и (если открыт) список.
  const refreshTasks = async () => {
    setBoardRefresh((value) => value + 1);
    if (registryView === "list" || listLoaded) await reloadTasks();
  };
  const applyFilters = async (nextFilters = filters) => {
    setFilters(nextFilters); setAppliedFilters(nextFilters); setSelectedTaskIds(new Set()); setPageIndex(0);
    // На доске колонки перезагрузятся сами по новым фильтрам; список — только если он открыт.
    // Отбор из отчёта пишет над доской, сколько задач: это число даёт загрузка списка.
    if (registryView !== "list" && !nextFilters.drillTitle) { setListLoaded(false); return; }
    try { await reloadTasks(nextFilters, 0); }
    catch (loadError) { toast.error(loadError instanceof Error ? loadError.message : "Не получилось обновить список"); }
  };
  const changePage = async (nextPageIndex: number) => {
    setPageIndex(nextPageIndex);
    try {
      await reloadTasks(appliedFilters, nextPageIndex);
    } catch (loadError) {
      toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить список задач");
    }
  };
  const finishBulk = async (report: BulkTaskCommandResponse) => {
    setSelectedTaskIds(new Set(report.failures.map((failure) => failure.taskId)));
    if (report.failureCount) {
      const reasons = report.failures.slice(0, 3).map((failure) => failure.error).join(". ");
      const more = report.failureCount > 3 ? ` И ещё ${report.failureCount - 3}.` : "";
      toast.warning(`Обновлено ${report.successCount}, не получилось ${report.failureCount}. ${reasons}.${more}`, { durationMs: 12000 });
    }
    await reloadTasks();
  };
  const bulkAssign = async () => {
    if (!bulkEngineerId) { toast.warning("Выберите инженера для массового назначения"); return; }
    setBulkBusy(true);
    try { await finishBulk(await m2Api.bulkAssignTasks([...selectedTaskIds], bulkEngineerId)); }
    catch (bulkError) { toast.error(bulkError instanceof Error ? bulkError.message : "Не получилось назначить инженера"); }
    finally { setBulkBusy(false); }
  };
  const bulkChangePeriod = async () => {
    if (!bulkPeriodFrom || !bulkPeriodTo) { toast.warning("Для массовой смены периода заполните обе даты"); return; }
    if (bulkPeriodFrom > bulkPeriodTo) { toast.warning("Начало периода не может быть позже конца"); return; }
    setBulkBusy(true);
    try {
      await finishBulk(await m2Api.bulkChangeTaskPeriod(
        [...selectedTaskIds], `${bulkPeriodFrom}T00:00:00.000Z`, `${bulkPeriodTo}T00:00:00.000Z`
      ));
    } catch (bulkError) { toast.error(bulkError instanceof Error ? bulkError.message : "Не получилось сменить срок"); }
    finally { setBulkBusy(false); }
  };
  const toggleTask = (id: string, selected: boolean) => setSelectedTaskIds((current) => {
    const next = new Set(current);
    if (selected) next.add(id); else next.delete(id);
    return next;
  });
  const openRequest = useRef(0);
  const openInFlight = useRef<{ readonly id: string; readonly promise: Promise<void> } | null>(null);
  const openTask = (id: string, updateRoute = true): Promise<void> => {
    // Повторный клик по той же задаче, пока она грузится, не запускает вторую загрузку.
    // Обновление после действия (updateRoute = false) всегда грузит заново.
    if (updateRoute && openInFlight.current?.id === id) return openInFlight.current.promise;
    const promise = loadTaskCard(id, updateRoute).finally(() => {
      if (openInFlight.current?.promise === promise) openInFlight.current = null;
    });
    openInFlight.current = { id, promise };
    return promise;
  };
  const loadTaskCard = async (id: string, updateRoute: boolean) => {
    // Сразу показываем, что задача открывается, а не ждём молча всю карточку.
    const request = ++openRequest.current;
    const previous = taskCard;
    setSelectedTaskId(id);
    if (previous?.task.id !== id) setTaskCard(null);
    if (updateRoute) onTaskRouteChange(id);
    try {
      const loaded = await m2Api.taskCard(id);
      if (request === openRequest.current) setTaskCard(loaded);
    } catch (loadError) {
      // Ответ устарел (пользователь уже открыл другое): ничего не трогаем.
      if (request !== openRequest.current) return;
      if (previous) {
        // Не удалось обновить или открыть связанную: остаёмся на текущей карточке.
        setSelectedTaskId(previous.task.id);
        setTaskCard(previous);
        if (updateRoute) onTaskRouteChange(previous.task.id, true);
      } else {
        setSelectedTaskId(null);
        setTaskCard(null);
        if (updateRoute) onTaskRouteChange(undefined, true);
      }
      throw loadError;
    }
  };
  const closeTask = () => {
    // Задачу открыли из паспорта прибора: возвращаемся в паспорт тем же шагом истории.
    if (onReturnToEquipment) { onReturnToEquipment(); return; }
    // Открыли ссылкой (из календаря, со страницы инженера или клиента): «Назад» туда же.
    if (openedViaLink()) { openRequest.current += 1; openInFlight.current = null; window.history.back(); return; }
    openRequest.current += 1; openInFlight.current = null; setSelectedTaskId(null); setTaskCard(null); setOpenOnMailTab(false); onTaskRouteChange();
  };
  // Ушли со страницы задач: незавершённые загрузки больше ничего не меняют.
  useEffect(() => () => { openRequest.current += 1; }, []);
  // С фильтром видна только часть колонки: место среди видимых карточек сбило бы общий порядок,
  // поэтому расставлять карточки можно на доске без фильтров (сортировка и этап не мешают).
  const boardFiltered = Boolean(appliedFilters.search || appliedFilters.engineerId || appliedFilters.siteId || appliedFilters.workTypeCode
    || appliedFilters.priority || appliedFilters.guarantee || appliedFilters.periodFrom || appliedFilters.periodTo || appliedFilters.overdue
    || appliedFilters.maintenancePlan || appliedFilters.drillTitle);
  const loadBoardColumn = async (status: string, offset: number, limit: number) => {
    // Отбор по этапу: остальные колонки видны пустыми («Не входит в отбор»), запрос не нужен.
    if (filterValues(appliedFilters.status).length && !filterValues(appliedFilters.status).includes(status)) return { items: [], total: 0, manualOrder: false };
    const page = await m2Api.tasksPage({
      ...taskPageQuery(appliedFilters),
      status,
      boardOrder: boardOrderFor(status),
      limit,
      offset,
      withAttention: false
    });
    return { items: page.items, total: page.total, manualOrder: page.boardOrdered };
  };
  useEffect(() => {
    // Доске нужны только статусы; справочники для фильтров лёгкие. Задачи колонки грузят сами.
    let reported = false;
    const report = (loadError: unknown) => {
      if (reported) return;
      reported = true;
      toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить задачи");
    };
    void m2Api.listCatalogValues("task-statuses").then(setTaskStatuses).catch(report);
    void m2Api.listCatalogValues("work-types").then(setWorkTypes).catch(report);
    void m2Api.listTaskEngineers().then(setEngineers).catch(report);
    void m2Api.listSiteNames().then(setSiteNames).catch(report);
  }, []);
  useEffect(() => {
    // Список задач грузим, когда открыта вкладка «Список» или над доской стоит отбор из отчёта (нужно число задач).
    if ((registryView !== "list" && !appliedFilters.drillTitle) || listLoaded) return;
    void reloadTasks().catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить список задач"));
  }, [registryView]);
  useEffect(() => {
    // Задача уже открыта или открывается по клику: повторно не загружаем.
    if (initialTaskId && initialTaskId === selectedTaskId) return;
    if (!initialTaskId) {
      openRequest.current += 1;
      openInFlight.current = null;
      setSelectedTaskId(null);
      setTaskCard(null);
      return;
    }
    void openTask(initialTaskId, false)
      .catch((loadError: unknown) => {
        setSelectedTaskId(null);
        setTaskCard(null);
        toast.error(loadError instanceof Error ? loadError.message : "Не получилось открыть задачу");
        // Не остаёмся на адресе задачи, которая не открылась: из паспорта назад в паспорт, иначе к задачам.
        onTaskRouteChange(undefined, true);
      });
  }, [initialTaskId]);
  // Выгрузка реестра задач: все задачи под текущим отбором, а не только открытая страница.
  // Фильтры те же, что применены на экране. Переключатель доски «Закрытые и отменённые»
  // в выгрузку не входит: он прячет колонки доски, а не меняет отбор, и файл реестра
  // должен отвечать фильтрам, а не виду.
  const exportExcel = async () => {
    setExporting(true);
    try {
      const { rows, truncated } = await allRegistryRows<TaskApiRecord>((limit, offset) => m2Api.tasksPage({
        ...taskPageQuery(appliedFilters), limit, offset
      }));
      // Пустой файл с одной шапкой человеку не нужен: говорим, что по отбору ничего нет.
      if (rows.length === 0) {
        toast.warning("По этому отбору задач нет: менять нечего, файл не нужен", { title: "Выгружать нечего" });
        return;
      }
      await downloadWorkbook(taskRegistrySheets(rows, {
        workTypes: Object.fromEntries(workTypes.map((item) => [item.code, item.name])),
        statuses: Object.fromEntries(taskStatuses.map((item) => [item.code, item.name]))
      }), registryFileName("Задачи"));
      toast.success(`В файле ${formatRussianCount(rows.length, ["задача", "задачи", "задач"])}${registryExportNote(truncated)}`, { title: "Задачи выгружены" });
    } catch (exportError) {
      toast.error(exportError instanceof Error ? exportError.message : "Не получилось выгрузить задачи", { title: "Файл не выгрузился" });
    } finally {
      setExporting(false);
    }
  };
  if (selectedTaskId && !taskCard) return <TaskCardLoading backLabel={taskBackLabel(Boolean(onReturnToEquipment))} onBack={closeTask} task={tasks.find((item) => item.id === selectedTaskId)} />;
  if (selectedTaskId && taskCard) return <TaskCard backLabel={taskBackLabel(Boolean(onReturnToEquipment))} card={taskCard} initialTab={openOnMailTab ? "mail" : "overview"} onBack={closeTask} onChanged={async () => { await Promise.all([refreshTasks(), openTask(selectedTaskId, false)]); }} onOpenRelated={async (id) => { await openTask(id).catch((openError: unknown) => toast.error(openError instanceof Error ? openError.message : "Не получилось открыть задачу")); }} workTypes={workTypes} />;
  return (
    <>
      <PageIntro
        actions={<>
          <Button busy={exporting} busyLabel="Готовим файл…" disabled={loading} onClick={() => void exportExcel()} variant="secondary">Скачать в Excel</Button>
          <Button disabled={formDataState === "loading"} icon="plus" onClick={() => void openCreationForm()}>{formDataState === "loading" ? "Открываем форму…" : "Создать задачу"}</Button>
        </>}
        title="Задачи"
        titleAside={<>
          <ViewSwitch items={[{ value: "board", label: "Доска" }, { value: "list", label: "Список" }, { value: "mail", label: "Письма" }]} label="Как показать задачи" onValueChange={(value) => { setRegistryView(value); setSelectedTaskIds(new Set()); setShowCompletedBoard(false); }} value={registryView} />
          {registryView === "board" ? <button aria-pressed={showCompletedBoard} className={`toggle-chip${showCompletedBoard ? " toggle-chip--on" : ""}`} onClick={() => setShowCompletedBoard((current) => !current)} type="button">Закрытые и отменённые</button> : null}
        </>}
      />

      <TaskCreationForm canAssignEngineer={canAssignEngineer} engineers={engineers} equipment={equipment} sites={sites} {...(mailDraft?.subject ? { initialTitle: mailDraft.subject.replace(/^(?:(?:re|fwd?|ответ|пересл)\s*:\s*)+/iu, "").slice(0, 200) } : {})} {...(mailDraft?.workTypeCode ? { initialWorkTypeCode: mailDraft.workTypeCode } : {})} {...(mailDraft && !mailDraft.lowConfidence && mailDraft.status !== "failed" ? { initialComment: mailCommentDraft(mailDraft) } : {})} {...(mailEquipment ? { initialEquipment: mailEquipment } : {})} {...(mailDraft ? { mail: mailDraft } : {})} key={mailDraft?.id ?? "manual-task"} onEquipmentAttached={(device) => setEquipment((current) => current.some((item) => item.id === device.id) ? current : [...current, device])} onOpenChange={(open) => { setFormOpen(open); if (!open) { setMailDraft(null); setMailEquipment(undefined); } }} onCreated={async (task) => {
        const draft = mailDraft;
        // Задача уже создана: форму закрываем сразу, чтобы повторное нажатие не создало вторую.
        setFormOpen(false); setMailDraft(null); setMailEquipment(undefined);
        if (draft) {
          try {
            // Сначала отметка «создана задача»: если письмо уже взял другой координатор, файлы не копируем.
            // После отметки служба отправит клиенту автоответ.
            await m2Api.updateMailInbox(draft.id, { status: "converted", taskId: task.id });
            const failedFiles = await m2Api.attachMailToTask(draft, task.id).catch(() => (draft.attachments?.length ?? 0) + (draft.rawStorageKey ? 1 : 0));
            if (failedFiles > 0) toast.warning(`Не получилось приложить к задаче файлов из письма: ${failedFiles}. Их можно загрузить вручную.`);
            toast.success(`Задача ${task.number} создана из письма. Клиенту уйдёт автоответ с номером заявки.`);
          } catch (mailError) {
            toast.error(mailError instanceof Error ? mailError.message : "Задача создана, но письмо не отмечено", { title: "Задача создана, письмо не отмечено" });
          }
          setMailRefresh((value) => value + 1);
        }
        await refreshTasks(); await openTask(task.id);
      }} open={formOpen} workTypes={workTypes} />

      {registryView !== "mail" && attention ? <TaskAttentionStrip applied={appliedFilters} counts={attention} onPick={(key, active) => {
        if (active) { void applyFilters(EMPTY_TASK_FILTERS); return; }
        const picked = attentionFilter(key);
        // Счётчик не переключает вид (17.11: «почему сразу в список кидает»): на доске остаются
        // все колонки, в них — только задачи из отбора; в списке — те же задачи строками.
        setShowCompletedBoard(false);
        void applyFilters({ ...EMPTY_TASK_FILTERS, status: picked.status, overdue: picked.overdue, sort: key === "overdue" ? "deadline_asc" : EMPTY_TASK_FILTERS.sort });
      }} /> : null}
      {registryView !== "mail" && appliedFilters.drillTitle ? <section aria-label="Отбор из отчёта" className="task-next-step task-drill">
        <div className="task-next-step__text">
          <strong>Из отчёта: {appliedFilters.drillTitle}</strong>
          <span>{drillPeriodText(appliedFilters)} · {formatRussianCount(total, ["задача", "задачи", "задач"])}</span>
        </div>
        <div className="task-next-step__actions">
          <Button onClick={() => void applyFilters(EMPTY_TASK_FILTERS)} variant="secondary">Показать все задачи</Button>
        </div>
      </section> : null}
      {registryView !== "mail" ? <FilterBar loading={loading} onReset={() => void applyFilters(EMPTY_TASK_FILTERS)} onSubmit={() => applyFilters()}><label className="filter-field--search">Поиск<input onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Номер или название" type="search" value={filters.search} /></label><MultiSelect label="Статус" onChange={(next) => setFilters((current) => ({ ...current, status: joinFilterValues(next), overdue: false }))} options={taskStatuses.filter((item) => item.isActive).map((item) => ({ value: item.code ?? item.id, label: item.name }))} value={filterValues(filters.status)} /><MultiSelect label="Инженер" onChange={(next) => setFilters((current) => ({ ...current, engineerId: joinFilterValues(next) }))} options={[{ value: "none", label: "Без инженера" }, ...engineers.map((engineer) => ({ value: engineer.id, label: engineer.fullName }))]} searchPlaceholder="Фамилия инженера" value={filterValues(filters.engineerId)} /><MultiSelect label="Площадка" onChange={(next) => setFilters((current) => ({ ...current, siteId: joinFilterValues(next) }))} options={siteNames.map((site) => ({ value: site.id, label: site.name }))} searchPlaceholder="Название площадки" value={filterValues(filters.siteId)} /><MultiSelect label="Вид работ" onChange={(next) => setFilters((current) => ({ ...current, workTypeCode: joinFilterValues(next) }))} options={workTypes.map((item) => ({ value: item.code ?? item.id, label: item.name }))} value={filterValues(filters.workTypeCode)} /><label>Откуда<Select onChange={(event) => setFilters((current) => ({ ...current, maintenancePlan: event.target.value as TaskRegistryFilters["maintenancePlan"] }))} value={filters.maintenancePlan}><option value="">Все задачи</option><option value="plan">По плану ТО</option><option value="single">Разовые</option></Select></label><label>Срочность<Select onChange={(event) => setFilters((current) => ({ ...current, priority: event.target.value }))} value={filters.priority}><option value="">Все</option><option value="urgent">Срочные</option><option value="planned">Плановые</option></Select></label><label>Гарантия<Select onChange={(event) => setFilters((current) => ({ ...current, guarantee: event.target.value }))} value={filters.guarantee}><option value="">Все</option><option value="G">Гарантийные</option><option value="none">Не гарантия</option><option value="N">Вина клиента</option></Select></label><label>Период с<DatePicker onChange={(periodFrom) => setFilters((current) => ({ ...current, periodFrom }))} value={filters.periodFrom} /></label><label>Период по<DatePicker onChange={(periodTo) => setFilters((current) => ({ ...current, periodTo }))} value={filters.periodTo} /></label><label>Сортировка<Select onChange={(event) => setFilters((current) => ({ ...current, sort: event.target.value as TaskRegistryFilters["sort"] }))} value={filters.sort}><option value="updated_desc">Сначала обновлённые</option><option value="updated_asc">Сначала давно обновлённые</option><option value="deadline_asc">По сроку ↑</option><option value="deadline_desc">По сроку ↓</option></Select></label></FilterBar> : null}

      {registryView === "list" && selectedTaskIds.size > 0 ? <section className="card task-bulk-actions"><CardHeader meta={`Выбрано: ${selectedTaskIds.size}`} title="Действия с выбранными задачами" /><div className="task-bulk-actions__grid"><EngineerSelectField ariaLabel="Инженер для выбранных задач" emptyLabel="Выберите инженера" engineers={engineers} label="Инженер" onChange={setBulkEngineerId} value={bulkEngineerId} /><Button busy={bulkBusy} busyLabel="Назначаем…" disabled={!bulkEngineerId} onClick={() => void bulkAssign()}>Назначить инженера</Button><label>Период с<DatePicker onChange={setBulkPeriodFrom} value={bulkPeriodFrom} /></label><label>Период по<DatePicker onChange={setBulkPeriodTo} value={bulkPeriodTo} /></label><Button busy={bulkBusy} busyLabel="Сохраняем…" disabled={!bulkPeriodFrom || !bulkPeriodTo} onClick={() => void bulkChangePeriod()} variant="secondary">Сменить срок</Button></div></section> : null}

      <DialogForm busy={boardAssignBusy} description="Задача встанет в «Назначена» на то место, куда вы её перенесли. Инженер получит уведомление." error={boardAssignError} onOpenChange={(open) => { if (!open) cancelBoardAssign(); }} onSubmit={(event) => void submitBoardAssign(event)} open={boardAssign !== null} submitLabel="Назначить" title={boardAssign ? `Назначить инженера · ${boardAssign.task.number}` : "Назначить инженера"}>
        {boardAssign ? <p className="form-hint">{boardAssign.task.title}</p> : null}
        <EngineerPicker items={boardSuggestions} onChange={setBoardAssignEngineer} state={boardSuggestionsState} value={boardAssignEngineer} />
      </DialogForm>
      {registryView === "board" ? <TaskBoard engineers={engineers} equipment={equipment} loadColumn={loadBoardColumn} onMove={moveTaskOnBoard} {...(canAssignEngineer ? { onAssign: assignFromBoard } : {})} {...(canArrangeBoard && !boardFiltered ? { onReorder: saveBoardPositions } : {})} onOpen={(id) => void openTask(id).catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось открыть задачу"))} queryKey={`${JSON.stringify(appliedFilters)}#${boardRefresh}`} showCompleted={showCompletedBoard} statuses={taskStatuses} tasks={tasks} visibleStatus={appliedFilters.status} /> : registryView === "list" ? <div className="workspace-grid workspace-grid--tasks workspace-grid--single">
        <section aria-label="Список задач" className="card card--table">

          {(loading || !listLoaded) && tasks.length === 0
            ? <ResourceState description="Подождите, список сейчас появится." status="loading" title="Загружаем задачи" />
            : <TaskTable engineers={engineers} equipment={equipment} filtered={Boolean(appliedFilters.search || appliedFilters.status || appliedFilters.engineerId || appliedFilters.siteId || appliedFilters.workTypeCode || appliedFilters.priority || appliedFilters.guarantee || appliedFilters.periodFrom || appliedFilters.periodTo || appliedFilters.overdue || appliedFilters.maintenancePlan)} onOpen={(id) => void openTask(id).catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось открыть задачу"))} onToggle={toggleTask} onToggleAll={(selected) => setSelectedTaskIds((current) => { const next = new Set(current); for (const task of tasks) { if (selected) next.add(task.id); else next.delete(task.id); } return next; })} selectedTaskIds={selectedTaskIds} tasks={tasks} />}
          <RegistryPagination ariaLabel="Страницы списка задач" alwaysShow onPageChange={(next) => void changePage(next)} onPageSizeChange={(size) => { setPageSize(size); void changePage(0); }} pageIndex={pageIndex} pageSize={pageSize} total={total} />
        </section>

      </div> : <MailInboxTab key={mailRefresh} onCreateTask={(mail) => void (async () => {
        // Прибор по S/N из письма подставляем в форму; если не нашёлся, координатор выберет сам.
        const device = await m2Api.mailEquipment(mail).catch(() => undefined);
        setMailEquipment(device);
        setMailDraft(mail);
        await openCreationForm();
      })()} onOpenTask={(taskId) => { setOpenOnMailTab(true); void openTask(taskId).catch((loadError: unknown) => { setOpenOnMailTab(false); toast.error(loadError instanceof Error ? loadError.message : "Не получилось открыть задачу"); }); }} />}
    </>
  );
}

interface EquipmentUiRecord {
  readonly id: string;
  readonly model: string;
  readonly manufacturer: string;
  readonly manufacturerId: string;
  readonly serial: string;
  readonly guarantee: string;
  readonly guaranteeCategoryId: string;
  readonly modelId: string;
  readonly organization: string;
  readonly place: string;
  readonly siteId: string;
  readonly payer: string;
  readonly payerId: string;
  readonly status: string;
  readonly statusCode: string;
  readonly tone: StatusTone;
  readonly next: string;
  readonly notes: string;
  readonly lastMeterReading?: number;
  readonly files: readonly string[];
  /** Файлы со ссылками: превью и открытие из паспорта. */
  readonly fileRecords: readonly EquipmentFileResponse[];
  readonly meterReadings: readonly EquipmentMeterReading[];
  readonly meterReadingsTotal: number;
  readonly history: readonly EquipmentHistoryEvent[];
  readonly historyTotal: number;
}

const EMPTY_PASSPORT_REFERENCES: EquipmentPassportReferences = {
  manufacturers: [], models: [], guaranteeCategories: [], statuses: []
};

function equipmentStatusTone(status: string): StatusTone {
  if (status === "В эксплуатации") return "success";
  if (status === "Требует ремонта") return "warning";
  if (status === "Списан") return "neutral";
  return "info";
}

function equipmentUiRecord(record: EquipmentApiRecord, card?: EquipmentCardResponse): EquipmentUiRecord {
  const statusName = record.statusName ?? record.status;
  return {
    id: record.id,
    serial: record.serialNumber,
    manufacturerId: record.manufacturerId ?? "",
    manufacturer: record.manufacturer,
    modelId: record.modelId ?? "",
    model: record.model,
    guaranteeCategoryId: record.guaranteeCategoryId ?? "",
    guarantee: record.guaranteeCategory ?? "Не указана",
    organization: record.organization ?? "Не указана",
    siteId: record.siteId ?? "",
    place: record.site ?? "Не указана",
    payerId: record.payerId ?? "",
    payer: record.payer ?? "Не указан",
    statusCode: record.status,
    status: statusName,
    tone: equipmentStatusTone(statusName),
    next: "—",
    notes: record.notes ?? "",
    ...(record.lastMeterReading !== undefined ? { lastMeterReading: record.lastMeterReading } : {}),
    files: card?.files.map((file) => file.originalName) ?? [],
    fileRecords: card?.files ?? [],
    meterReadings: card?.meterReadings.items ?? [],
    meterReadingsTotal: card?.meterReadings.total ?? 0,
    history: card?.history.items ?? [],
    historyTotal: card?.history.total ?? 0
  };
}

function EquipmentPassportForm({
  records,
  record,
  references,
  open,
  onOpenChange,
  onSave
}: {
  readonly records: readonly EquipmentUiRecord[];
  readonly record?: EquipmentUiRecord;
  readonly references: EquipmentPassportReferences;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSave: (record: EquipmentUiRecord, files: readonly File[]) => Promise<void>;
}) {
  const [manufacturerId, setManufacturerId] = useState(record?.manufacturerId ?? "");
  const [modelId, setModelId] = useState(record?.modelId ?? "");
  const [selectedFiles, setSelectedFiles] = useState<readonly File[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Пока паспорт сохраняется, окно не закрыть и не отправить второй раз.
  const [busy, setBusy] = useState(false);
  const availableModels = references.models.filter((item) => item.manufacturerId === manufacturerId);

  useEffect(() => {
    if (!open) return;
    if (record) {
      setManufacturerId(record.manufacturerId ?? "");
      setModelId(record.modelId ?? "");
      setSelectedFiles([]);
      setError(null);
      return;
    }
    const nextManufacturerId = references.manufacturers[0]?.id ?? "";
    const nextModelId = references.models.find((item) => item.manufacturerId === nextManufacturerId)?.id ?? "";
    setManufacturerId(nextManufacturerId);
    setModelId(nextModelId);
    setSelectedFiles([]);
    setError(null);
  }, [open, record, references]);

  useEffect(() => {
    if (!manufacturerId || record) return;
    if (availableModels.some((item) => item.id === modelId)) return;
    setModelId(availableModels[0]?.id ?? "");
  }, [availableModels, manufacturerId, modelId, record]);

  const changeManufacturer = (event: ChangeEvent<HTMLSelectElement>) => {
    const nextManufacturerId = event.target.value;
    setManufacturerId(nextManufacturerId);
    setModelId(references.models.find((item) => item.manufacturerId === nextManufacturerId)?.id ?? "");
  };

  const chooseFiles = (event: ChangeEvent<HTMLInputElement>) => {
    setSelectedFiles(Array.from(event.target.files ?? []));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const serial = String(data.get("serialNumber") ?? "").trim();
    // Открытая страница реестра — не весь реестр: S/N сверяем и с поиском по всей базе (аудит 17.11, № 66).
    const sameSerial = hasEquipmentSerialConflict(records, serial, record?.id)
      || hasEquipmentSerialConflict(
        (await m2Api.equipmentPage({ search: serial, limit: 20 }).then((page) => page.items).catch(() => [])).map((item) => ({ id: item.id, serial: item.serialNumber })),
        serial, record?.id);
    if (sameSerial) {
      setError("Прибор с таким S/N уже существует. Регистр и пробелы при проверке не учитываются.");
      return;
    }
    const manufacturer = references.manufacturers.find((item) => item.id === manufacturerId);
    const model = references.models.find((item) => item.id === modelId);
    const guaranteeCategoryId = String(data.get("guaranteeCategoryId") ?? "");
    const guarantee = references.guaranteeCategories.find((item) => item.id === guaranteeCategoryId);
    const statusCode = String(data.get("status") ?? "");
    const status = references.statuses.find((item) => item.code === statusCode);
    if (!manufacturer || !model || !guarantee || !status) {
      setError("Выберите значения из серверных справочников");
      return;
    }
    setBusy(true);
    try {
      await onSave({
        id: record?.id ?? "",
        serial,
        manufacturerId,
        manufacturer: manufacturer.name,
        modelId,
        model: model.name,
        guaranteeCategoryId,
        guarantee: guarantee.name,
        organization: record?.organization ?? "Не указана",
        statusCode,
        status: status.name,
        tone: equipmentStatusTone(status.name),
        siteId: record?.siteId ?? "",
        place: record?.place ?? "Не указана",
        payerId: record?.payerId ?? "",
        payer: record?.payer ?? "Не указан",
        next: record?.next ?? "—",
        notes: String(data.get("notes") ?? "").trim(),
        ...(record?.lastMeterReading !== undefined ? { lastMeterReading: record.lastMeterReading } : {}),
        files: record?.files ?? [],
        fileRecords: record?.fileRecords ?? [],
        meterReadings: record?.meterReadings ?? [],
        meterReadingsTotal: record?.meterReadingsTotal ?? 0,
        history: record?.history ?? [],
        historyTotal: record?.historyTotal ?? 0
      }, selectedFiles);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Не получилось сохранить паспорт");
    } finally {
      setBusy(false);
    }
  };

  return (
    <DialogForm
      asPage
      backLabel={record ? "К прибору" : "К приборам"}
      busy={busy}
      description="Поля со звёздочкой обязательны."
      error={error}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      size="lg"
      submitLabel={record ? "Сохранить изменения" : "Создать паспорт"}
      title={record ? "Изменить паспорт" : "Новый прибор"}
    >
      <label className="field-wide field-pair">S/N *<input autoFocus defaultValue={record?.serial} maxLength={200} name="serialNumber" placeholder="Например, BS620-001" required /><small>Серийный номер должен быть уникальным. Пробелы не учитываются.</small></label>
      <label>Производитель *<Select name="manufacturerId" onChange={changeManufacturer} required value={manufacturerId}>{references.manufacturers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></label>
      <label>Модель *<Select name="modelId" onChange={(event) => setModelId(event.target.value)} required value={modelId}>{availableModels.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select></label>
      {/* Категорию гарантии на экране не показываем: гарантия «плавающая», её решают по каждой
          заявке (встреча 16.11). В базе значение остаётся — от него зависит прайс по категориям. */}
      <input name="guaranteeCategoryId" type="hidden" value={record?.guaranteeCategoryId || references.guaranteeCategories[0]?.id || ""} />
      <label>Статус *<Select defaultValue={record?.statusCode || references.statuses[0]?.code} name="status" required>{references.statuses.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</Select></label>
      <label className="field-wide">Примечания<AutoTextarea defaultValue={record?.notes} maxLength={5000} name="notes" placeholder="Служебные сведения о приборе" rows={3} /></label>
      <label className="field-wide field-file">Файлы<span className="field-file__control"><input accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" multiple name="files" onChange={chooseFiles} type="file" /></span><small>{selectedFiles.length ? `Выбрано: ${selectedFiles.map((file) => file.name).join(", ")}` : record?.files.length ? `Уже прикреплено: ${record.files.join(", ")}` : "Документы, фото или видео прибора"}</small></label>
    </DialogForm>
  );
}

function EquipmentAssignmentForm({
  kind,
  record,
  options,
  open,
  onOpenChange,
  onApply
}: {
  readonly kind: EquipmentAssignmentKind;
  readonly record: EquipmentUiRecord;
  readonly options: readonly { readonly id: string; readonly name: string }[];
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onApply: (change: NewEquipmentAssignmentChange) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const currentId = kind === "site_change" ? record.siteId : record.payerId;
  const available = options.filter((option) => option.id !== currentId);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const targetId = String(data.get("targetId") ?? "");
    const target = options.find((option) => option.id === targetId);
    if (!target) {
      setError(kind === "site_change" ? "Выберите площадку" : "Выберите плательщика");
      return;
    }
    setBusy(true);
    try {
      const occurredAt = localDateTimeToIso(String(data.get("occurredAt") ?? ""));
      assertNotFutureCompanyMoment(occurredAt, "Дата перемещения");
      await onApply({
        kind,
        targetId: target.id,
        targetName: target.name,
        occurredAt,
        comment: String(data.get("comment") ?? "")
      });
    } catch (changeError) {
      setError(changeError instanceof Error ? changeError.message : "Не получилось сохранить изменение");
    } finally {
      setBusy(false);
    }
  };
  return (
    <DialogForm
      busy={busy}
      description={`Сейчас: ${kind === "site_change" ? record.place : record.payer}`}
      error={error}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitLabel={kind === "site_change" ? "Сменить место" : "Сменить плательщика"}
      title={kind === "site_change" ? "Смена места установки" : "Смена плательщика"}
    >
      <label>{kind === "site_change" ? "Новая площадка" : "Новый плательщик"} *<Select defaultValue={available.length === 1 ? available[0]?.id : ""} name="targetId" required><option disabled value="">{kind === "site_change" ? "Выберите площадку" : "Выберите плательщика"}</option>{available.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</Select></label>
      <label>Когда произошло *<DateTimePicker defaultValue={localDateTimeInputValue()} max={companyToday()} maxMessage="Событие не могло произойти позже сегодняшнего дня" name="occurredAt" required /></label>
      <label className="field-wide">Комментарий *<AutoTextarea maxLength={2000} name="comment" placeholder="Причина перемещения или смены плательщика" required rows={3} /></label>
    </DialogForm>
  );
}

function ManualEquipmentHistoryForm({
  record,
  open,
  onOpenChange,
  onAdd
}: {
  readonly record: EquipmentUiRecord;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onAdd: (draft: ManualEquipmentHistoryDraft) => Promise<void>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const occurredAt = localDateTimeToIso(String(data.get("occurredAt") ?? ""));
      assertNotFutureCompanyMoment(occurredAt, "Дата события");
      await onAdd({
        occurredAt,
        summary: String(data.get("summary") ?? ""),
        client: String(data.get("client") ?? ""),
        description: String(data.get("description") ?? "")
      });
    } catch (historyError) {
      setError(historyError instanceof Error ? historyError.message : "Не получилось добавить запись");
    } finally {
      setBusy(false);
    }
  };
  return (
    <DialogForm
      busy={busy}
      description="Запись займёт своё место в общей хронологии."
      error={error}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      size="lg"
      submitLabel="Добавить в историю"
      title="Прошлое событие прибора"
    >
      <label>Дата и время события *<DateTimePicker max={companyToday()} maxMessage="Событие не могло произойти позже сегодняшнего дня" name="occurredAt" required /></label>
      <label>Вид / название события *<input maxLength={200} name="summary" placeholder="Например, диагностика" required /></label>
      <label className="field-wide">Клиент на дату события *<input defaultValue={record.place} maxLength={500} name="client" required /></label>
      <label className="field-wide">Исходное описание<AutoTextarea maxLength={50000} name="description" placeholder="Можно оставить пустым, если описания в источнике не было" rows={7} /></label>
    </DialogForm>
  );
}

function AssignmentHistorySection({
  title,
  events,
  empty
}: {
  readonly title: string;
  readonly events: readonly EquipmentHistoryEvent[];
  readonly empty: string;
}) {
  return (
    <section className="card equipment-card-section">
      <CardHeader meta={formatRussianCount(events.length, ["запись", "записи", "записей"])} title={title} />
      {events.length > 0 ? <div className="history-feed">{events.map((event) => {
        const previous = event.previousValue?.name?.trim();
        const next = event.newValue?.name?.trim();
        const hasTransition = Boolean(previous || next);
        return <article className="history-feed__item" key={event.id}>
          <div aria-hidden="true" className="history-feed__rail"><span className="history-feed__dot" /></div>
          <div className="history-feed__body">
            <time dateTime={event.occurredAt}>{formatEquipmentAssignmentDate(event.occurredAt)}</time>
            <strong className="history-feed__actor">{event.author?.name ?? "Система"}</strong>
            {hasTransition ? <div className="history-feed__status"><span className="history-feed__chip history-feed__chip--muted">{previous || "—"}</span><span aria-hidden="true" className="history-feed__arrow">→</span><span className="history-feed__chip">{next || "не указано"}</span></div> : <p className="history-feed__text">{formatEquipmentAssignmentChange(event)}</p>}
            {event.comment || event.description ? <p className="history-feed__note">{event.comment || event.description}</p> : null}
          </div>
        </article>;
      })}</div> : <div className="task-empty"><Icon name="clock" size={22} /><p>{empty}</p></div>}
    </section>
  );
}

/** Откуда показание счётчика без задачи: служба переноса из 1С пишет его от «Системы», остальное внесено руками. */
function meterReadingSource(reading: EquipmentMeterReading): string {
  return reading.author.name === "Система" || !reading.author.id ? "Перенос из 1С" : "Внесено вручную";
}

function EquipmentCard({
  initialTab,
  record,
  readOnly,
  onBack,
  onEdit,
  onApply,
  onAddManual,
  onLoadMoreHistory,
  onLoadMoreMeterReadings,
  sites,
  payers
}: {
  readonly record: EquipmentUiRecord;
  readonly readOnly: boolean;
  readonly onBack: () => void;
  readonly onEdit?: () => void;
  readonly onApply: (change: NewEquipmentAssignmentChange) => Promise<void>;
  readonly onAddManual: (draft: ManualEquipmentHistoryDraft) => Promise<void>;
  readonly onLoadMoreHistory: () => Promise<void>;
  readonly onLoadMoreMeterReadings: () => Promise<void>;
  readonly sites: readonly SiteOption[];
  /** Вкладка, с которой открыть карточку (ссылка из плана ТО — «План ТО»). */
  readonly initialTab?: EquipmentCardTab | undefined;
  readonly payers: readonly PayerOption[];
}) {
  const [changeKind, setChangeKind] = useState<EquipmentAssignmentKind | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<EquipmentCardTab>(initialTab ?? "history");
  // Запчасти, которые выдавали и ставили по задачам прибора (вкладка «Запчасти»).
  const [partUsage, setPartUsage] = useState<readonly PartUsageRecord[] | null>(null);
  // Все задачи прибора (встреча 18.11: «в карточке прибора — все его заявки, задачи, с которыми он связан»).
  const [allTasks, setAllTasks] = useState<readonly TaskApiRecord[] | null>(null);
  const [allTasksTotal, setAllTasksTotal] = useState(0);
  // Закрытые и отменённые — по переключателю, как на доске задач (встреча 19.11).
  const [showClosedTasks, setShowClosedTasks] = useState(false);
  // Числа на вкладках видны сразу, а не после нажатия (18.11: «написано „Запчасти“, а там пусто»).
  useEffect(() => {
    if (allTasks !== null) return;
    void m2Api.tasksPage({ equipmentId: record.id, limit: 200, sort: "updated_desc" })
      .then((page) => { setAllTasks(page.items); setAllTasksTotal(page.total); })
      .catch((loadError: unknown) => { setAllTasks([]); toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить задачи прибора"); });
  }, [record.id]);
  // Запчасти, которые склад отметил подходящими к модели этого прибора (0073).
  const [modelParts, setModelParts] = useState<readonly PartModelLink[] | null>(null);
  useEffect(() => {
    if (partUsage !== null) return;
    void m2Api.equipmentPartUsage(record.id).then(setPartUsage).catch((loadError: unknown) => { setPartUsage([]); toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить запчасти прибора"); });
    if (record.modelId) void m2Api.modelParts(record.modelId).then(setModelParts).catch(() => setModelParts([]));
    else setModelParts([]);
  }, [record.id]);
  // Вкладка помнится в шаге истории: «Назад» вернёт на неё же.
  useEffect(() => {
    const state = currentRouteState();
    if (window.location.pathname === "/" && state?.equipmentId === record.id && state.equipmentTab !== detailTab) {
      window.history.replaceState({ ...state, equipmentTab: detailTab }, "");
    }
  }, [detailTab, record.id]);
  const [openTasks, setOpenTasks] = useState<readonly TaskApiRecord[] | null>(null);
  // Инженер не видит плательщиков, в том числе в истории прибора.
  const history = readOnly ? record.history.filter((event) => event.eventType !== "payer_change") : record.history;
  const siteChanges = record.history.filter((event) => event.eventType === "site_change");
  const payerChanges = readOnly ? [] : record.history.filter((event) => event.eventType === "payer_change");
  const placeUnset = record.place === "Не указана";
  const payerUnset = record.payer === "Не указан";
  const organizationUnset = record.organization === "Не указана";
  useEffect(() => {
    // Открытые задачи по прибору: главное, что нужно знать о нём сейчас.
    let active = true;
    setOpenTasks(null);
    void m2Api.equipmentOpenTasks(record.id)
      .then((items) => { if (active) setOpenTasks(items); })
      .catch(() => { if (active) setOpenTasks([]); });
    return () => { active = false; };
  }, [record.id]);
  const openTask = (id: string) => {
    // Переход в раздел задач с открытой карточкой. Текущий шаг истории запоминает паспорт,
    // чтобы «Назад» и «К прибору» вернули сюда, а не на доску задач.
    window.history.replaceState({ ...currentRouteState(), view: "equipment", equipmentId: record.id }, "", window.location.pathname);
    window.history.pushState({ fromEquipmentId: record.id }, "", taskPathname(id));
    window.dispatchEvent(new PopStateEvent("popstate", { state: { fromEquipmentId: record.id } }));
  };
  const apply = async (change: NewEquipmentAssignmentChange) => {
    await onApply(change);
    setChangeKind(null);
  };
  return (
    <div className="equipment-card-view">
      <EntityDetailToolbar backLabel={openedViaLink() ? "Назад" : "К приборам"} onBack={onBack} />
      <header className="task-head">
        <div className="task-head__meta">
          <span className="task-head__number">S/N {record.serial}</span>
          <StatusBadge tone={record.tone}>{record.status}</StatusBadge>
        </div>
        <h1>{record.manufacturer} {record.model}</h1>
        <p>{placeUnset ? null : record.place}</p>
      </header>
      <div className="task-layout">
        <div className="task-layout__main">
          <section className="task-section" aria-labelledby={`equipment-open-tasks-${record.id}`}>
            <header className="task-section__head"><h3 id={`equipment-open-tasks-${record.id}`}>Открытые задачи</h3></header>
            {openTasks === null
              ? <div className="skeleton-row"><Skeleton className="skeleton-row__a" /><Skeleton className="skeleton-row__b" /><Skeleton className="skeleton-row__c" /></div>
              : openTasks.length > 0
                ? <ul className="equipment-tasks">{openTasks.map((task) => <li key={task.id}><button className="equipment-tasks__item" onClick={() => openTask(task.id)} type="button">
                    <span className="equipment-tasks__number">{task.number}</span>
                    <strong>{task.title}</strong>
                    <StatusBadge tone={TASK_STATUS_TONES[task.status] ?? "warning"}>{TASK_STATUS_LABELS[task.status] ?? task.status}</StatusBadge>
                    <small>{task.engineerName ?? "Инженер не назначен"}{task.periodTo ? ` · до ${formatTaskDate(task.periodTo)}` : ""}{task.isOverdue ? " · просрочена" : ""}</small>
                  </button></li>)}</ul>
                : <div className="task-section__empty"><p>Открытых задач по прибору нет.</p></div>}
          </section>
          <PageTabs items={[
            { value: "history", label: "История", ...(readOnly ? {} : { badge: record.historyTotal }) },
            { value: "tasks", label: "Все задачи", ...(allTasks ? { badge: allTasksTotal } : {}) },
            { value: "meters", label: "Счётчик", badge: record.meterReadingsTotal },
            { value: "files", label: "Файлы", badge: record.fileRecords.length },
            { value: "movements", label: "Перемещения", badge: siteChanges.length + payerChanges.length },
            { value: "plan", label: "План ТО" },
            { value: "parts", label: "Запчасти", ...(partUsage && modelParts ? { badge: new Set([...partUsage.map((item) => item.partId), ...modelParts.map((item) => item.partId)]).size } : {}) }
          ]} label="Разделы карточки прибора" onValueChange={setDetailTab} value={detailTab} />
          {detailTab === "history" ? <section className="task-section equipment-history" aria-labelledby="equipment-history-title">
            <header className="task-section__head">
              <h3 id="equipment-history-title">История прибора</h3>
              {!readOnly ? <Button icon="plus" onClick={() => setManualOpen(true)} variant="secondary">Добавить прошлое событие</Button> : null}
            </header>
            {history.length > 0 ? <ol className="equipment-history-list">{history.map((event) => <li className="task-history__item" key={event.id}>
              <span aria-hidden="true" className={`task-history__dot task-history__dot--${event.eventType === "task" ? "success" : event.eventType === "part_replacement" ? "warning" : "info"}`} />
              <div className="task-history__body">
                <div className="task-history__line">
                  <span className={`equipment-history__kind equipment-history__kind--${event.eventType}`}>{equipmentHistoryEventLabel(event.eventType)}</span>
                  <strong>{equipmentHistoryPartText(event) ?? event.summary}</strong>
                  <time dateTime={event.occurredAt}>{formatEquipmentAssignmentDate(event.occurredAt)}</time>
                </div>
                <span className="task-history__actor">{[event.author?.name ?? "Система", event.client].filter(Boolean).join(" · ")}</span>
                {event.description ? <p className="task-history__comment">{equipmentHistoryDescription(event)}</p> : null}
                {event.attachment ? <span className="task-history__actor">Файл: {event.attachment.name}</span> : null}
              </div>
            </li>)}</ol> : <div className="task-section__empty"><p>Истории пока нет.</p></div>}
            {record.history.length < record.historyTotal ? <Button className="equipment-load-more" onClick={() => void onLoadMoreHistory()} variant="secondary">Показать ещё события</Button> : null}
          </section> : null}
          {detailTab === "meters" ? <section className="task-section" aria-labelledby={`equipment-meters-${record.id}`}>
            <header className="task-section__head"><h3 id={`equipment-meters-${record.id}`}>Показания счётчика</h3><span className="muted">{record.meterReadings.length} из {record.meterReadingsTotal}</span></header>
            {/* Без строки-пояснения (встреча 19.11): откуда число, видно по ссылке «Задача» в строке показания. */}
            {record.meterReadings.length > 0 ? <div className="table-scroll"><table className="data-table equipment-meters-table"><thead><tr><th scope="col">Дата</th><th className="numeric" scope="col">Показание</th><th className="numeric" scope="col">Прирост</th><th scope="col">Кто записал</th><th scope="col">Откуда</th></tr></thead><tbody>
              {record.meterReadings.map((reading, index) => {
                const previous = record.meterReadings[index + 1];
                const delta = previous ? reading.reading - previous.reading : undefined;
                return <tr key={reading.id}><td>{formatEquipmentAssignmentDate(reading.measuredAt)}</td><td className="numeric"><strong>{reading.reading.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}</strong></td><td className="numeric">{delta === undefined ? "—" : `${delta >= 0 ? "+" : "−"}${Math.abs(delta).toLocaleString("ru-RU", { maximumFractionDigits: 2 })}`}</td><td>{reading.author.name}</td><td>{reading.taskId ? <EntityLink target={{ kind: "task", id: reading.taskId }}>Задача</EntityLink> : <span className="muted">{meterReadingSource(reading)}</span>}</td></tr>;
              })}
            </tbody></table></div> : <div className="task-section__empty"><p>Показаний пока нет.</p></div>}
            {record.meterReadings.length < record.meterReadingsTotal ? <Button className="equipment-load-more" onClick={() => void onLoadMoreMeterReadings()} variant="secondary">Показать ещё показания</Button> : null}
          </section> : null}
          {detailTab === "files" ? <section className="task-section" aria-labelledby={`equipment-files-${record.id}`}>
            <header className="task-section__head"><h3 id={`equipment-files-${record.id}`}>Файлы прибора</h3></header>
            <FileGallery emptyText="Файлов пока нет." files={record.fileRecords} />
          </section> : null}
          {detailTab === "tasks" ? <section className="task-section" aria-labelledby={`equipment-all-tasks-${record.id}`}>
            <header className="task-section__head"><h3 id={`equipment-all-tasks-${record.id}`}>Все задачи прибора</h3>{allTasks && allTasks.length > 0 ? <CompletedTasksToggle onChange={setShowClosedTasks} value={showClosedTasks} /> : null}</header>
            {allTasks === null ? <div className="task-section__empty"><p>Загружаем задачи…</p></div> : allTasks.length === 0 ? <div className="task-section__empty"><p>Задач по этому прибору ещё не было.</p></div> : !showClosedTasks && !allTasks.some(isOpenTask) ? <div className="task-section__empty"><p>Активных задач нет.</p></div> : <div className="table-scroll"><table className="data-table task-list-table"><thead><tr><th scope="col">Номер</th><th scope="col">Задача</th><th scope="col">Инженер</th><th scope="col">Срок</th><th scope="col">Этап</th></tr></thead><tbody>
              {/* Номер и название — отдельными столбцами: строки не «едут» от длины названия (встреча 19.11). */}
              {allTasks.filter((task) => showClosedTasks || isOpenTask(task)).map((task) => <tr key={task.id}>
                <td className="task-list-table__number"><EntityLink target={{ kind: "task", id: task.id }}>{task.number}</EntityLink></td>
                <td><EntityLink target={{ kind: "task", id: task.id }}><strong>{task.title}</strong></EntityLink></td>
                <td>{task.engineerId ? <EntityLink target={{ kind: "engineer", id: task.engineerId }}>{task.engineerName ?? "Инженер"}</EntityLink> : <span className="muted">не назначен</span>}</td>
                <td className="cell-date">{task.status === "closed" ? formatTaskDate(task.completedAt ?? task.visitDate) : task.periodTo ? `до ${formatTaskDate(task.periodTo)}` : "—"}</td>
                <td><StatusBadge tone={TASK_STATUS_TONES[task.status] ?? "warning"}>{TASK_STATUS_LABELS[task.status] ?? task.status}</StatusBadge></td>
              </tr>)}
            </tbody></table></div>}
            {allTasks && allTasksTotal > allTasks.length ? <p className="muted">Показаны последние {formatRussianCount(allTasks.length, ["задача", "задачи", "задач"])} из {allTasksTotal}.</p> : null}
          </section> : null}
          {detailTab === "plan" ? <EquipmentPlanTab device={{ id: record.id, serialNumber: record.serial, manufacturer: record.manufacturer, model: record.model, status: record.status, ...(record.organization ? { organization: record.organization } : {}), ...(record.place ? { site: record.place } : {}) }} readOnly={readOnly} /> : null}
          {detailTab === "parts" ? <section className="task-section" aria-labelledby={`equipment-model-parts-${record.id}`}>
            <header className="task-section__head"><h3 id={`equipment-model-parts-${record.id}`}>Подходят к {record.manufacturer} {record.model}</h3></header>
            {modelParts === null ? <div className="task-section__empty"><p>Загружаем…</p></div> : modelParts.length === 0 ? <div className="task-section__empty"><p>Склад ещё не отметил запчасти для этой модели.</p></div> : <ul className="equipment-model-parts">
              {modelParts.map((link) => <li key={link.partId}><EntityLink target={{ kind: "part", id: link.partId }}><span className="engineer-page__number">{link.articleNumber}</span> {link.partName}</EntityLink></li>)}
            </ul>}
          </section> : null}
          {detailTab === "parts" ? <section className="task-section" aria-labelledby={`equipment-parts-${record.id}`}>
            <header className="task-section__head"><h3 id={`equipment-parts-${record.id}`}>Ставили на этот прибор</h3></header>
            {partUsage === null ? <div className="task-section__empty"><p>Загружаем запчасти…</p></div> : partUsage.length === 0 ? <div className="task-section__empty"><p>По задачам этого прибора запчасти ещё не выдавали.</p></div> : <div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Запчасть</th><th className="numeric" scope="col">Кол-во</th><th scope="col">Состояние</th><th scope="col">Задача</th><th scope="col">Когда</th></tr></thead><tbody>
              {partUsage.map((item, index) => <tr key={`${item.partId}-${item.taskId}-${index}`}>
                <td><EntityLink target={{ kind: "part", id: item.partId }}><span className="engineer-page__number">{item.articleNumber}</span> {item.partName}</EntityLink></td>
                <td className="numeric">{item.quantity.toLocaleString("ru-RU")}</td>
                <td>{item.status === "installed" ? "Установлена" : "Выдана инженеру"}</td>
                <td>{item.taskId ? <EntityLink target={{ kind: "task", id: item.taskId }}>{item.taskNumber}</EntityLink> : "—"}</td>
                <td>{formatTaskDate(item.date)}</td>
              </tr>)}
            </tbody></table></div>}
          </section> : null}
          {detailTab === "movements" ? <div className="task-work">
            <AssignmentHistorySection empty="Перемещений пока нет." events={siteChanges} title="Смены места установки" />
            {readOnly ? null : <AssignmentHistorySection empty="Смен плательщика пока нет." events={payerChanges} title="Смены плательщика" />}
          </div> : null}
        </div>
        <aside className="task-layout__aside" aria-label="Паспорт прибора">
          <section className="task-props">
            <header className="task-props__head"><h2>Паспорт</h2>{!readOnly && onEdit ? <Button onClick={onEdit} variant="ghost">Изменить</Button> : null}</header>
            <dl>
              <div><dt>Производитель</dt><dd>{record.manufacturer}</dd></div>
              <div><dt>Модель</dt><dd>{record.model}</dd></div>
              <div><dt>S/N</dt><dd>{record.serial}</dd></div>
              <div><dt>Статус</dt><dd><StatusBadge tone={record.tone}>{record.status}</StatusBadge></dd></div>
            </dl>
            <dl>
              <div><dt>Площадка</dt><dd>{placeUnset ? <span className="is-empty">Не указана</span> : <EntityLink target={record.siteId ? { kind: "site", id: record.siteId } : undefined}>{record.place}</EntityLink>}{readOnly ? null : <button className="text-button" onClick={() => setChangeKind("site_change")} type="button">{placeUnset ? "Указать" : "Сменить"}</button>}</dd></div>
              {/* Организация и плательщик часто одно и то же юрлицо: тогда одна строка вместо двух одинаковых. */}
              {!readOnly && !organizationUnset && !payerUnset && nameRepeats(record.payer, record.organization)
                ? <div><dt>Организация и плательщик</dt><dd>{record.payer}<button className="text-button" onClick={() => setChangeKind("payer_change")} type="button">Сменить плательщика</button></dd></div>
                : <>
                  <div><dt>Организация</dt><dd>{organizationUnset ? <span className="is-empty">Не указана</span> : record.organization}</dd></div>
                  {readOnly ? null : <div><dt>Плательщик</dt><dd>{payerUnset ? <span className="is-empty">Не указан</span> : record.payer}<button className="text-button" onClick={() => setChangeKind("payer_change")} type="button">{payerUnset ? "Указать" : "Сменить"}</button></dd></div>}
                </>}
            </dl>
            <dl>
              <div><dt>Счётчик</dt><dd>{record.lastMeterReading === undefined ? <span className="is-empty">Нет показаний</span> : record.lastMeterReading.toLocaleString("ru-RU", { maximumFractionDigits: 2 })}<small>обновляется после закрытия задачи</small></dd></div>
              {record.notes ? <div><dt>Примечание</dt><dd>{record.notes}</dd></div> : null}
            </dl>
          </section>
          {readOnly ? null : <EquipmentSpendSection equipmentId={record.id} />}
        </aside>
      </div>
      {changeKind ? <EquipmentAssignmentForm kind={changeKind} onApply={apply} onOpenChange={(open) => { if (!open) setChangeKind(null); }} open options={changeKind === "site_change" ? sites : payers} record={record} /> : null}
      <ManualEquipmentHistoryForm onAdd={async (draft) => { await onAddManual(draft); setManualOpen(false); }} onOpenChange={setManualOpen} open={manualOpen} record={record} />
    </div>
  );
}

/**
 * Затраты по прибору в его карточке (ТЗ, блок 8): итог за период, работы и запчасти, по скольким
 * счетам. Считает база так же, как отчёт «Затраты по приборам». Кому деньги не видны, блока нет.
 */
function EquipmentSpendSection({ equipmentId }: { readonly equipmentId: string }) {
  const [period, setPeriod] = useState<EquipmentSpendPeriod>("this_year");
  const [state, setState] = useState<{ readonly kind: "loading" } | { readonly kind: "hidden" } | { readonly kind: "failed" } | { readonly kind: "loaded"; readonly spend: EquipmentSpend }>({ kind: "loading" });
  useEffect(() => {
    let active = true;
    setState((current) => (current.kind === "hidden" ? current : { kind: "loading" }));
    void m2Api.equipmentSpend(equipmentId, equipmentSpendRange(period, companyToday()))
      .then((spend) => { if (active) setState(spend ? { kind: "loaded", spend } : { kind: "hidden" }); })
      .catch(() => { if (active) setState({ kind: "failed" }); });
    return () => { active = false; };
  }, [equipmentId, period]);
  if (state.kind === "hidden") return null;
  const lines = state.kind === "loaded" ? equipmentSpendLines(state.spend) : null;
  return (
    <section aria-labelledby={`equipment-spend-${equipmentId}`} className="task-props equipment-spend">
      <header className="task-props__head"><h2 id={`equipment-spend-${equipmentId}`}>Затраты</h2></header>
      <div aria-label="Период затрат" className="equipment-spend__periods" role="group">
        {EQUIPMENT_SPEND_PERIODS.map((item) => <button aria-pressed={period === item.value} className={`toggle-chip${period === item.value ? " toggle-chip--on" : ""}`} key={item.value} onClick={() => setPeriod(item.value)} type="button">{item.label}</button>)}
      </div>
      {state.kind === "loading" ? <div className="skeleton-row"><Skeleton className="skeleton-row__a" /><Skeleton className="skeleton-row__b" /></div> : null}
      {state.kind === "failed" ? <p className="equipment-spend__empty">Не получилось посчитать затраты. Обновите страницу.</p> : null}
      {state.kind === "loaded" && lines ? <div className="equipment-spend__sum">
        <strong>{lines.total}</strong>
        <span>{lines.split}</span>
        <small>{lines.basis}. Неотменённые счета, как в отчёте «Затраты по приборам»</small>
      </div> : null}
      {state.kind === "loaded" && !lines ? <p className="equipment-spend__empty">{equipmentSpendEmptyText(period)}</p> : null}
    </section>
  );
}

/** Паспорт открывается: сразу каркас с названием прибора, данные подгружаются следом. */
function EquipmentCardLoading({ record, onBack }: { readonly record?: Pick<EquipmentUiRecord, "manufacturer" | "model" | "serial">; readonly onBack: () => void }) {
  return <div aria-busy="true" className="equipment-card-loading" role="status">
    <EntityDetailToolbar backLabel={openedViaLink() ? "Назад" : "К приборам"} onBack={onBack} />
    <header className="task-head">
      {record ? <div className="task-head__meta"><span className="task-head__number">S/N {record.serial}</span></div> : null}
      <h1>{record ? `${record.manufacturer} ${record.model}` : "Открываем паспорт…"}</h1>
    </header>
    <span className="sr-only">Открываем паспорт прибора</span>
    <div className="task-layout">
      <div className="task-layout__main">
        <Skeleton className="equipment-card-loading__block" />
        <Skeleton className="equipment-card-loading__block equipment-card-loading__block--tall" />
      </div>
      <aside className="task-layout__aside"><Skeleton className="equipment-card-loading__aside" /></aside>
    </div>
  </div>;
}

/** Цвет колонки статуса прибора на доске; новые статусы из справочника — нейтральные. */
const EQUIPMENT_STATUS_COLORS: Readonly<Record<string, string>> = {
  in_use: "#1f8a52", needs_repair: "#e07a2e", in_repair: "#2f86c4", written_off: "#8a9aa3"
};

function EquipmentPage({ engineer = false, initialEquipmentId, initialTab }: { readonly engineer?: boolean; readonly initialEquipmentId?: string | undefined; readonly initialTab?: EquipmentCardTab | undefined }) {
  const { pageSize, setPageSize } = usePageSize(engineer ? "my-equipment" : "equipment");
  // Доска по статусам (просьба 17.11); у инженера — только список своих приборов.
  const [registryView, setRegistryView] = useState<"board" | "list">(engineer ? "list" : "board");
  const [records, setRecords] = useState<readonly EquipmentUiRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [references, setReferences] = useState<EquipmentPassportReferences>(EMPTY_PASSPORT_REFERENCES);
  const [sites, setSites] = useState<readonly SiteOption[]>([]);
  const [payers, setPayers] = useState<readonly PayerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<EquipmentRegistryFilters>(EMPTY_EQUIPMENT_REGISTRY_FILTERS);
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Паспорт, который сейчас открывается из списка: показываем его каркас.
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [siteChangeId, setSiteChangeId] = useState<string | null>(null);
  // Состояние выгрузки стоит здесь, рядом с остальными: ниже по коду есть ранние return
  // (открытый паспорт и его каркас), а хуки должны вызываться в одном порядке всегда.
  const [exporting, setExporting] = useState(false);
  const editingRecord = records.find((record) => record.id === editingId);
  const selectedRecord = records.find((record) => record.id === selectedId);
  const siteChangeRecord = records.find((record) => record.id === siteChangeId);
  const changeFilter = (name: keyof EquipmentRegistryFilters, value: string) => {
    setFilters((current) => ({ ...current, [name]: value }));
    setPageIndex(0);
  };

  // Актуальный открытый паспорт для асинхронных ответов (замыкание могло устареть).
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const refreshRegistry = async () => {
    const page = await m2Api.equipmentPage({
      limit: pageSize,
      offset: pageIndex * pageSize,
      ...(filters.search ? { search: filters.search } : {}),
      ...(filters.manufacturer ? { manufacturer: filters.manufacturer } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.site ? { site: filters.site } : {}),
      ...(filters.payer ? { payer: filters.payer } : {})
    });
    // Подробная запись открытого паспорта не затирается строкой списка (иначе мигают история и форма).
    setRecords((current) => {
      const rows = page.items.map((item) => equipmentUiRecord(item));
      const openId = selectedIdRef.current;
      const detailed = openId ? current.find((item) => item.id === openId) : undefined;
      if (!detailed) return rows;
      // Поля паспорта берём из свежей строки, историю, счётчик и файлы оставляем из подробной записи.
      const keepDetails = (row: EquipmentUiRecord): EquipmentUiRecord => ({ ...row, history: detailed.history, historyTotal: detailed.historyTotal, meterReadings: detailed.meterReadings, meterReadingsTotal: detailed.meterReadingsTotal, files: detailed.files, fileRecords: detailed.fileRecords });
      return rows.some((item) => item.id === detailed.id) ? rows.map((item) => item.id === detailed.id ? keepDetails(item) : item) : [detailed, ...rows];
    });
    setTotal(page.total);
  };

  useEffect(() => {
    const shell = document.querySelector(".main-shell");
    if (shell instanceof HTMLElement) shell.scrollTop = 0;
  }, [selectedId, openingId]);

  useEffect(() => {
    let active = true;
    Promise.all([m2Api.passportReferences(), m2Api.listSites(), m2Api.listPayers()])
      .then(([loadedReferences, loadedSites, loadedPayers]) => {
        if (!active) return;
        setReferences(loadedReferences);
        setSites(loadedSites);
        setPayers(loadedPayers);
      })
      .catch((error: unknown) => {
        if (active) toast.error(error instanceof Error ? error.message : "Не получилось загрузить приборы");
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(() => {
      setLoading(true);
      m2Api.equipmentPage({
        limit: pageSize,
        offset: pageIndex * pageSize,
        ...(filters.search ? { search: filters.search } : {}),
        ...(filters.manufacturer ? { manufacturer: filters.manufacturer } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.site ? { site: filters.site } : {}),
        ...(filters.payer ? { payer: filters.payer } : {})
      }).then((page) => {
        if (!active) return;
        setRecords(page.items.map((item) => equipmentUiRecord(item)));
        setTotal(page.total);
      }).catch((error: unknown) => {
        if (active) toast.error(error instanceof Error ? error.message : "Не получилось загрузить приборы");
      }).finally(() => { if (active) setLoading(false); });
    }, filters.search ? 250 : 0);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [filters, pageIndex, pageSize]);

  const save = async (next: EquipmentUiRecord, files: readonly File[]) => {
    const input = {
      serialNumber: next.serial,
      manufacturerId: next.manufacturerId,
      modelId: next.modelId,
      guaranteeCategoryId: next.guaranteeCategoryId,
      status: next.statusCode,
      notes: next.notes
    };
    const stored = editingRecord
      ? await m2Api.updateEquipment(editingRecord.id, input)
      : await m2Api.createEquipment(input);
    let uploadWarning: string | undefined;
    if (files.length > 0) {
      try {
        await m2Api.uploadEquipmentFiles(stored.id, files);
      } catch (uploadError) {
        uploadWarning = uploadError instanceof Error ? uploadError.message : "Не получилось загрузить файлы";
      }
    }
    await refreshRegistry();
    // Открытый паспорт загружаем заново целиком: иначе история, счётчик и файлы пропадают.
    if (selectedIdRef.current) await openCard(selectedIdRef.current);
    setFormOpen(false);
    setEditingId(null);
    if (uploadWarning) toast.warning(uploadWarning);
  };

  const openCreate = () => {
    setEditingId(null);
    setFormOpen(true);
  };

  const openEdit = (id: string) => {
    setEditingId(id);
    setFormOpen(true);
  };

  // Номер последнего открытия паспорта: ответ на прежний клик не переключает экран на другой прибор.
  const openCardRequest = useRef(0);
  const openCard = async (id: string) => {
    const request = ++openCardRequest.current;
    // Открываем из списка (а не обновляем уже открытый): сразу каркас паспорта, а не тишина.
    const opening = selectedIdRef.current !== id;
    if (opening) setOpeningId(id);
    try {
      const card = await m2Api.equipmentCard(id, { prefetchOpenTasks: opening });
      if (request !== openCardRequest.current) return;
      const detailed = equipmentUiRecord(card.passport, card);
      setRecords((items) => items.some((item) => item.id === id)
        ? items.map((item) => item.id === id ? detailed : item)
        : [detailed, ...items]);
      setSelectedId(id);
      // Шаг истории ведёт в открытый паспорт: «Назад» со страницы запчасти, инженера или задачи
      // возвращает в этот прибор, а не в список приборов (18.11).
      const state = currentRouteState();
      if (window.location.pathname === "/" && state?.equipmentId !== id) window.history.replaceState({ view: "equipment", equipmentId: id }, "");
    } catch (error) {
      if (request !== openCardRequest.current) return;
      toast.error(error instanceof Error ? error.message : "Не получилось открыть паспорт прибора");
    } finally {
      if (request === openCardRequest.current) setOpeningId(null);
    }
  };

  // «К приборам»: незавершённые загрузки паспорта больше не открывают его снова.
  const closeCard = () => {
    openCardRequest.current += 1;
    // Паспорт открыли ссылкой (со страницы инженера, клиента, запчасти): «Назад» туда же.
    if (openedViaLink()) { window.history.back(); return; }
    setOpeningId(null);
    setSelectedId(null);
    // Шаг истории снова означает список приборов, а не этот паспорт.
    if (currentRouteState()?.equipmentId) window.history.replaceState({ view: "equipment" }, "");
  };
  // Ушли из раздела приборов: поздний ответ не трогает чужой шаг истории.
  useEffect(() => () => { openCardRequest.current += 1; }, []);

  // Возврат из задачи «Назад»: открываем тот паспорт, из которого в неё перешли.
  // Ждём первую загрузку списка, иначе она затрёт подробные данные паспорта.
  const initialCardOpened = useRef(false);
  useEffect(() => {
    if (!initialEquipmentId || initialCardOpened.current || loading) return;
    initialCardOpened.current = true;
    void openCard(initialEquipmentId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  const applyAssignmentTo = async (record: EquipmentUiRecord, change: NewEquipmentAssignmentChange) => {
    await m2Api.changeEquipmentAssignment(record.id, change.kind, {
      targetId: change.targetId,
      occurredAt: change.occurredAt,
      comment: change.comment
    });
    // Пока сохраняли, пользователь мог открыть другой прибор: тогда только обновляем список.
    if (selectedIdRef.current === record.id) await openCard(record.id);
    else await refreshRegistry();
  };

  const applyAssignment = async (change: NewEquipmentAssignmentChange) => {
    if (!selectedRecord) throw new Error("Прибор не выбран");
    await applyAssignmentTo(selectedRecord, change);
  };

  const addManualHistoryRecord = async (draft: ManualEquipmentHistoryDraft) => {
    if (!selectedRecord) throw new Error("Прибор не выбран");
    const equipmentId = selectedRecord.id;
    await m2Api.addEquipmentHistory(equipmentId, {
      occurredAt: draft.occurredAt,
      summary: draft.summary,
      client: draft.client,
      description: draft.description
    });
    // Перечитываем историю, только если этот паспорт всё ещё открыт.
    if (selectedIdRef.current === equipmentId) await openCard(equipmentId);
  };

  const loadMoreHistory = async () => {
    if (!selectedRecord) return;
    try {
      const page = await m2Api.equipmentHistoryPage(selectedRecord.id, selectedRecord.history.length);
      setRecords((items) => items.map((item) => item.id === selectedRecord.id ? {
        ...item,
        history: [...item.history, ...page.items],
        historyTotal: page.total
      } : item));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не получилось загрузить историю");
    }
  };

  const loadMoreMeterReadings = async () => {
    if (!selectedRecord) return;
    try {
      const page = await m2Api.equipmentMeterReadingsPage(selectedRecord.id, selectedRecord.meterReadings.length);
      setRecords((items) => items.map((item) => item.id === selectedRecord.id ? {
        ...item,
        meterReadings: [...item.meterReadings, ...page.items],
        meterReadingsTotal: page.total
      } : item));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Не получилось загрузить показания");
    }
  };

  if (selectedRecord) {
    return (
      <>
        <EquipmentCard initialTab={selectedRecord.id === initialEquipmentId ? initialTab : undefined} key={selectedRecord.id} onAddManual={addManualHistoryRecord} onApply={applyAssignment} onBack={closeCard} {...(engineer ? {} : { onEdit: () => openEdit(selectedRecord.id) })} onLoadMoreHistory={loadMoreHistory} onLoadMoreMeterReadings={loadMoreMeterReadings} payers={payers} readOnly={engineer} record={selectedRecord} sites={sites} />
        {!engineer ? <EquipmentPassportForm key={`passport-${editingId ?? "card-edit"}`} onOpenChange={(open) => { setFormOpen(open); if (!open) setEditingId(null); }} onSave={save} open={formOpen} references={references} {...(editingRecord ? { record: editingRecord } : {})} records={records} /> : null}
      </>
    );
  }

  if (openingId) return <EquipmentCardLoading onBack={closeCard} {...(records.find((record) => record.id === openingId) ? { record: records.find((record) => record.id === openingId)! } : {})} />;

  const filteredEmpty = Boolean(filters.search || filters.manufacturer || filters.status || filters.site || filters.payer);
  const initialLoading = loading && records.length === 0;
  // Выгрузка всех найденных приборов, а не открытой страницы: столбцы те же, что в реестре.
  const exportExcel = async () => {
    setExporting(true);
    try {
      const { rows, truncated } = await allRegistryRows<EquipmentApiRecord>((limit, offset) => m2Api.equipmentPage({
        limit,
        offset,
        ...(filters.search ? { search: filters.search } : {}),
        ...(filters.manufacturer ? { manufacturer: filters.manufacturer } : {}),
        ...(filters.status ? { status: filters.status } : {}),
        ...(filters.site ? { site: filters.site } : {}),
        ...(filters.payer ? { payer: filters.payer } : {})
      }));
      const statuses = Object.fromEntries(references.statuses.map((item) => [item.code, item.name]));
      await downloadWorkbook(equipmentRegistrySheets(rows, statuses), registryFileName(engineer ? "Мои приборы" : "Приборы"));
      toast.success(`В файле ${formatRussianCount(rows.length, ["прибор", "прибора", "приборов"])}${registryExportNote(truncated)}`, { title: "Приборы выгружены" });
    } catch (exportError) {
      toast.error(exportError instanceof Error ? exportError.message : "Не получилось выгрузить приборы", { title: "Файл не выгрузился" });
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <PageIntro
        actions={<>
          <Button busy={exporting} busyLabel="Готовим файл…" disabled={loading || total === 0} onClick={() => void exportExcel()} variant="secondary">Скачать в Excel</Button>
          {engineer ? null : <Button icon="plus" onClick={openCreate}>Добавить прибор</Button>}
        </>}
        description={engineer ? "Приборы с ваших заявок и их история обслуживания." : "Найдите прибор, откройте паспорт или добавьте новый."}
        title={engineer ? "Мои приборы" : "Приборы"}
        {...(engineer ? {} : { titleAside: <ViewSwitch items={[{ value: "board", label: "Доска" }, { value: "list", label: "Список" }]} label="Как показать приборы" onValueChange={setRegistryView} value={registryView} /> })}
      />
      {!engineer ? <EquipmentPassportForm key={`passport-${editingId ?? "new"}`} onOpenChange={(open) => { setFormOpen(open); if (!open) setEditingId(null); }} onSave={save} open={formOpen} references={references} {...(editingRecord ? { record: editingRecord } : {})} records={records} /> : null}
      {!engineer && siteChangeRecord ? <EquipmentAssignmentForm kind="site_change" onApply={async (change) => { await applyAssignmentTo(siteChangeRecord, change); setSiteChangeId(null); }} onOpenChange={(open) => { if (!open) setSiteChangeId(null); }} open options={sites} record={siteChangeRecord} /> : null}
      <section className="registry-toolbar" aria-labelledby="equipment-search-title">
        <label className="registry-toolbar__search" htmlFor="equipment-search">
          <span className="sr-only" id="equipment-search-title">Поиск приборов</span>
          <input id="equipment-search" onChange={(event) => changeFilter("search", event.target.value)} placeholder="S/N, модель или организация" title={engineer ? "Ищет по S/N, модели, производителю, площадке и организации. Можно несколько слов сразу, например модель и площадку." : "Ищет по S/N, модели, производителю, площадке, организации и плательщику. Можно несколько слов сразу, например модель и площадку."} type="search" value={filters.search} />
        </label>
        <div className="registry-toolbar__filters" aria-label="Фильтры списка приборов">
          {/* Встреча 18.11: в фильтрах можно выбрать несколько значений, как в задачах. */}
          <MultiSelect compact emptyLabel="Все производители" label="Производитель" onChange={(next) => changeFilter("manufacturer", joinFilterValues(next))} options={references.manufacturers.map((value) => ({ value: value.id, label: value.name }))} value={filterValues(filters.manufacturer)} />
          <MultiSelect compact emptyLabel="Все статусы" label="Статус" onChange={(next) => changeFilter("status", joinFilterValues(next))} options={references.statuses.map((value) => ({ value: value.code, label: value.name }))} value={filterValues(filters.status)} />
          <MultiSelect compact emptyLabel="Все площадки" label="Площадка" onChange={(next) => changeFilter("site", joinFilterValues(next))} options={sites.map((value) => ({ value: value.id, label: value.name }))} searchPlaceholder="Название площадки" value={filterValues(filters.site)} />
          {engineer ? null : <MultiSelect compact emptyLabel="Все плательщики" label="Плательщик" onChange={(next) => changeFilter("payer", joinFilterValues(next))} options={payers.map((value) => ({ value: value.id, label: value.name }))} searchPlaceholder="Название плательщика" value={filterValues(filters.payer)} />}
          {filteredEmpty ? <Button onClick={() => { setFilters(EMPTY_EQUIPMENT_REGISTRY_FILTERS); setPageIndex(0); }} variant="ghost">Сбросить</Button> : null}
        </div>
      </section>
      {registryView === "board" ? <StatusBoard<EquipmentUiRecord>
        columns={references.statuses.map((status) => ({ key: status.code, title: status.name, color: EQUIPMENT_STATUS_COLORS[status.code] ?? "#5f7f99", outside: filterValues(filters.status).length > 0 && !filterValues(filters.status).includes(status.code) }))}
        emptyText="Пусто"
        itemKey={(record) => record.id}
        label="Доска приборов"
        load={async (status, offset, limit) => {
          const page = await m2Api.equipmentPage({
            limit, offset, status,
            ...(filters.search ? { search: filters.search } : {}),
            ...(filters.manufacturer ? { manufacturer: filters.manufacturer } : {}),
            ...(filters.site ? { site: filters.site } : {}),
            ...(filters.payer ? { payer: filters.payer } : {})
          });
          return { items: page.items.map((item) => equipmentUiRecord(item)), total: page.total };
        }}
        onOpen={(record) => void openCard(record.id)}
        queryKey={JSON.stringify(filters)}
        renderCard={(record) => <>
          <span className="task-board-card__top">S/N {record.serial}</span>
          <strong>{record.manufacturer} {record.model}</strong>
          <small>{record.place}</small>
          {/* Плательщик, повторяющий площадку, не показываем (встреча 18.11: «дублирующая информация»). */}
          {record.payer !== "Не указан" && !nameRepeats(record.payer, record.place) ? <span className="task-board-card__foot"><span className="task-board-card__eng">{record.payer}</span></span> : null}
        </>}
      /> : null}
      {registryView === "list" ? <section className="card card--table" aria-labelledby="equipment-table-title">
        <CardHeader headingId="equipment-table-title" {...(initialLoading ? {} : { meta: formatRussianCount(total, ["прибор", "прибора", "приборов"]) })} title={engineer ? "Приборы с ваших задач" : "Все приборы"} />
        {initialLoading
          ? <ResourceState description="Подождите, список приборов сейчас появится." status="loading" title="Загружаем приборы" />
          : <>
            {/* data-label: на телефоне строка разворачивается в карточку, подпись берётся отсюда. */}
            <div className="table-scroll equipment-registry-scroll">
              <table className="data-table equipment-registry-table">
                <thead><tr><th scope="col">Прибор</th><th scope="col">S/N</th><th scope="col">Площадка</th>{engineer ? null : <th scope="col">Плательщик</th>}<th scope="col">Статус</th>{engineer ? null : <th scope="col"><span className="sr-only">Действия</span></th>}</tr></thead>
                <tbody>
                  {records.map((record) => <tr className="data-table__selectable" key={record.id} onClick={() => void openCard(record.id)}>
                    <td className="equipment-registry-table__wide" data-label="Прибор"><strong>{record.manufacturer} {record.model}</strong></td>
                    <td className="equipment-registry-table__serial" data-label="S/N">{record.serial}</td>
                    <td data-label="Площадка">{record.place === "Не указана" ? <span className="muted">Не указана</span> : record.place}</td>
                    {engineer ? null : <td data-label="Плательщик">{record.payer === "Не указан" ? <span className="muted">Не указан</span> : record.payer}</td>}
                    <td data-label="Статус"><StatusBadge tone={record.tone}>{record.status}</StatusBadge></td>
                    {engineer ? null : <td className="equipment-registry-table__wide" onClick={(event) => event.stopPropagation()}><div className="table-actions equipment-registry-actions"><Button className="button--compact" onClick={() => setSiteChangeId(record.id)} variant="ghost">Сменить место</Button><IconButton icon="edit" label="Изменить паспорт" onClick={() => openEdit(record.id)} /></div></td>}
                  </tr>)}
                  {records.length === 0 ? <tr><td className="equipment-registry-empty" colSpan={engineer ? 4 : 6}><ResourceState description={filteredEmpty ? "Измените поиск или сбросьте фильтры." : engineer ? "Приборы с ваших заявок появятся здесь." : "Добавьте прибор, чтобы вести паспорт и историю обслуживания."} status={filteredEmpty ? "filtered-empty" : "empty"} title={filteredEmpty ? "Приборы не найдены" : "Приборов пока нет"} /></td></tr> : null}
                </tbody>
              </table>
            </div>
            <RegistryPagination ariaLabel="Страницы списка приборов" alwaysShow onPageChange={setPageIndex} onPageSizeChange={(size) => { setPageSize(size); setPageIndex(0); }} pageIndex={pageIndex} pageSize={pageSize} total={total} />
          </>}
      </section> : null}
    </>
  );
}

// Технические коды ошибок отправки простыми словами; незнакомый код показываем как есть.
// Повторно отправляем только временные сбои; где повтора нет, так и пишем.
const NOTIFICATION_ERROR_TEXT: Readonly<Record<string, string>> = {
  max_attempts_exceeded: "не удалось отправить после нескольких попыток",
  channel_delivery_failed: "канал отправки вернул ошибку",
  channel_not_registered: "этот канал отправки не подключён",
  notification_delivery_lease_expired: "отправка прервалась на середине, повторно не отправляем, чтобы не было дублей; сообщение могло не дойти",
  notification_delivery_result_recording_failed: "сообщение, скорее всего, отправлено, но результат не записался; повторно не отправляем",
  smtp_connection_failed: "почтовый сервер недоступен",
  smtp_authentication_failed: "почтовый сервер не принял логин и пароль",
  smtp_authentication_unavailable: "почтовый сервер не поддерживает вход",
  smtp_starttls_unavailable: "почтовый сервер не поддерживает защищённое соединение",
  smtp_invalid_address: "неверный адрес e-mail",
  smtp_recipient_rejected: "почтовый сервер не знает такого адреса",
  reply_attachment_unavailable: "не удалось взять приложенный файл из хранилища, служба попробует ещё раз",
  smtp_message_rejected: "почтовый сервер отклонил письмо",
  smtp_invalid_message: "письмо составлено с ошибкой",
  smtp_temporary_failure: "временный сбой почтового сервера",
  smtp_protocol_error: "ошибка связи с почтовым сервером",
  smtp_delivery_outcome_unknown: "связь оборвалась после передачи, неизвестно, дошло ли письмо; повторно не отправляем",
  smtp_channel_mismatch: "письмо попало не в тот канал",
  telegram_chat_rejected: "Telegram не принял сообщение: бот заблокирован или чат не найден",
  telegram_invalid_chat_id: "неверный номер чата Telegram",
  telegram_bot_token_rejected: "Telegram не принял ключ бота",
  telegram_connection_failed: "Telegram недоступен",
  telegram_temporary_failure: "временный сбой Telegram",
  telegram_delivery_outcome_unknown: "связь оборвалась после передачи, неизвестно, дошло ли сообщение; повторно не отправляем",
  telegram_channel_mismatch: "сообщение попало не в тот канал",
  max_user_rejected: "MAX не принял сообщение: сотрудник не запускал бота, остановил его или номер неверный",
  max_invalid_user_id: "неверный номер MAX",
  max_bot_token_rejected: "MAX не принял ключ бота",
  max_certificate_untrusted: "в службе нет сертификата Минцифры, без него MAX недоступен",
  max_connection_failed: "MAX недоступен",
  max_temporary_failure: "временный сбой MAX",
  max_delivery_outcome_unknown: "связь оборвалась после передачи, неизвестно, дошло ли сообщение; повторно не отправляем",
  max_channel_mismatch: "сообщение попало не в тот канал",
  // Название канала после «channel_not_registered:».
  email: "e-mail",
  max: "MAX",
  telegram: "Telegram"
};

function notificationErrorText(code: string): string {
  return code.split(":").map((part) => NOTIFICATION_ERROR_TEXT[part.trim()] ?? part.trim()).filter(Boolean).join(": ");
}

/** Ярлык события для подписи под темой письма: пустая строка, если тема его уже называет. */
function eventLabelOutsideSubject(subject: string | undefined, label: string): string {
  if (!subject) return "";
  return subject.toLocaleLowerCase("ru-RU").includes(label.toLocaleLowerCase("ru-RU")) ? "" : label;
}

function NotificationsPage() {
  const { pageSize, pageSizeRef, setPageSize } = usePageSize("notifications");
  const [items, setItems] = useState<readonly NotificationJournalRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  // По умолчанию все каналы: раньше был выбран только e-mail, и сообщения мессенджера были не видны.
  const [filters, setFilters] = useState({ channel: "", status: "", eventCode: "", recipient: "" });
  const [openId, setOpenId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  // Инженеру и кладовщику журнал отдают только по их адресам: об этом надо сказать прямо,
  // иначе «3 из 3» читается как «система отправила всего три письма».
  const [ownOnly, setOwnOnly] = useState(false);
  const reload = async (current = filters, targetPageIndex = pageIndex) => {
    setLoading(true);
    try {
      const page = await m2Api.notifications({
        ...current,
        limit: pageSizeRef.current,
        offset: registryPageOffset(targetPageIndex, pageSizeRef.current)
      });
      setItems(page.items);
      setTotal(page.total);
      setOwnOnly(page.ownOnly === true);
    } catch (loadError) {
      toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить уведомления");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { void reload(); }, []);
  const changeFilter = (key: keyof typeof filters, value: string) => {
    setFilters((current) => ({ ...current, [key]: value }));
  };
  const changePage = (nextPageIndex: number) => {
    setPageIndex(nextPageIndex);
    void reload(filters, nextPageIndex);
  };
  const statusLabel: Readonly<Record<string, string>> = {
    queued: "В очереди", sending: "Отправка начата", sent: "Отправлено", delivered: "Доставлено", failed: "Ошибка", cancelled: "Отменено"
  };
  const eventLabel: Readonly<Record<string, string>> = {
    task_application_accepted: "Заявка принята", task_engineer_assigned: "Инженер назначен",
    task_engineer_accepted: "Инженер принял", task_work_completed: "Работы завершены",
    task_rework_requested: "Возврат на доработку", task_overdue: "Просрочка", task_maintenance_soon: "Скоро плановое ТО",
    stock_reservation_created: "Новый резерв запчастей", stock_reservation_ready: "Запчасти можно забрать"
  };
  const tone = (status: string): StatusTone => status === "failed" ? "danger" : status === "delivered" || status === "sent" ? "success" : "warning";
  const channelLabel: Readonly<Record<string, string>> = { email: "E-mail", telegram: "Telegram", max: "MAX", sms: "СМС" };
  const filtered = Boolean(filters.status || filters.eventCode || filters.recipient || filters.channel);
  return <><PageIntro title="Уведомления" />
    <FilterBar loading={loading} onReset={() => { const reset = { channel: "", status: "", eventCode: "", recipient: "" }; setFilters(reset); setPageIndex(0); void reload(reset, 0); }} onSubmit={() => { setPageIndex(0); return reload(filters, 0); }}>
      <MultiSelect emptyLabel="Все каналы" label="Канал" onChange={(next) => changeFilter("channel", joinFilterValues(next))} options={[{ value: "email", label: "E-mail" }, { value: "max", label: "MAX" }, { value: "telegram", label: "Telegram" }]} value={filterValues(filters.channel)} />
      <MultiSelect emptyLabel="Все события" label="Событие" onChange={(next) => changeFilter("eventCode", joinFilterValues(next))} options={Object.entries(eventLabel).map(([value, label]) => ({ value, label }))} value={filterValues(filters.eventCode)} />
      <MultiSelect emptyLabel="Все статусы" label="Статус" onChange={(next) => changeFilter("status", joinFilterValues(next))} options={Object.entries(statusLabel).map(([value, label]) => ({ value, label }))} value={filterValues(filters.status)} />
      <label className="filter-field--search">Адресат<input onChange={(event) => changeFilter("recipient", event.target.value)} placeholder="E-mail или номер чата" type="search" value={filters.recipient} /></label>
    </FilterBar>
    <section className="card card--table" aria-label="Журнал уведомлений">
      {/* Инженеру и кладовщику журнал отдают только по их адресам: иначе «3 из 3» читается
          как «система отправила всего три письма». */}
      {ownOnly ? <CardHeader meta="только адресованные вам" title="Журнал отправки" /> : null}
      {loading && items.length === 0 ? <ResourceState description="Подождите, письма сейчас появятся." status="loading" title="Загружаем уведомления" />
        : items.length === 0 ? <ResourceState description={filtered ? "Измените условия или сбросьте фильтры." : "Письма появятся здесь, когда система отправит сообщения по заявкам."} status={filtered ? "filtered-empty" : "empty"} title={filtered ? "Уведомлений по этим условиям нет" : "Уведомлений пока нет"} />
          : <div className="table-scroll table-cards"><table className="data-table notification-table"><thead><tr><th scope="col">Когда</th><th scope="col">Кому</th><th scope="col">О чём</th><th scope="col">Канал</th><th scope="col">Статус</th></tr></thead><tbody>
            {items.map((notification) => {
              const open = openId === notification.id;
              // Подпись под темой: ярлык события, если тема его не называет, и число попыток.
              // Когда нечего писать, подписи нет вовсе, а не пустая строка под заголовком.
              // 18.11: название события под темой повторяло её («Заявка … принята» / «Заявка принята»).
              // Остаётся только число попыток, когда их было несколько.
              const subtitle = notification.attempts > 1 ? `попыток: ${notification.attempts}` : "";
              return <React.Fragment key={notification.id}>
                <tr className={`data-table__selectable${notification.status === "failed" ? " notification-table__failed" : ""}`} onClick={() => setOpenId(open ? null : notification.id)}>
                  <td className="notification-table__when" data-label="Когда">{formatDisplayDate(notification.createdAt, true)}</td>
                  <td data-label="Кому">{notification.recipientAddress}</td>
                  <td className="cell-wide" data-label="О чём"><button aria-controls={`notification-body-${notification.id}`} aria-expanded={open} className="notification-table__toggle" onClick={(event) => { event.stopPropagation(); setOpenId(open ? null : notification.id); }} type="button"><strong>{notification.subject || eventLabel[notification.eventCode] || "Письмо"}</strong></button>{subtitle ? <small>{subtitle}</small> : null}</td>
                  <td data-label="Канал">{channelLabel[notification.channel] ?? notification.channel}</td>
                  <td data-label="Статус"><StatusBadge tone={tone(notification.status)}>{statusLabel[notification.status] ?? "Статус"}</StatusBadge></td>
                </tr>
                {open ? <tr className="notification-table__detail" id={`notification-body-${notification.id}`}><td colSpan={5}>
                  <p className="notification-table__body">{notification.body}</p>
                  {notification.status === "failed" && (notification.diagnosticError || notification.lastError) ? <div className="notification-item__error" role="alert"><strong>Что случилось:</strong> {notificationErrorText(notification.diagnosticError ?? notification.lastError ?? "")}</div> : null}
                </td></tr> : null}
              </React.Fragment>;
            })}
          </tbody></table></div>}
      <RegistryPagination ariaLabel="Страницы журнала уведомлений" alwaysShow onPageChange={changePage} onPageSizeChange={(size) => { setPageSize(size); changePage(0); }} pageIndex={pageIndex} pageSize={pageSize} total={total} />
    </section></>;
}

function NotificationTemplatesPage() {
  const [templates, setTemplates] = useState<readonly NotificationTemplateResponse[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [editing, setEditing] = useState<NotificationTemplateResponse | null>(null);
  const [deactivating, setDeactivating] = useState<NotificationTemplateResponse | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    void m2Api.notificationTemplates()
      .then(setTemplates)
      .catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить шаблоны"))
      .finally(() => setLoading(false));
  }, []);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const data = new FormData(event.currentTarget);
    const problem = notificationTemplateProblem({
      subject: String(data.get("subjectTemplate") ?? ""),
      body: String(data.get("bodyTemplate") ?? ""),
      allowedVariables: editing.allowedVariables
    });
    if (problem) { setFormError(problem); return; }
    setSaving(true); setFormError(null);
    try {
      const updated = await m2Api.updateNotificationTemplate(editing.code, {
        subjectTemplate: String(data.get("subjectTemplate") ?? ""),
        bodyTemplate: String(data.get("bodyTemplate") ?? ""),
        isActive: editing.isActive
      });
      setTemplates((current) => current.map((item) => item.code === updated.code ? updated : item));
      setEditing(null);
    } catch (saveError) {
      const text = saveError instanceof Error ? saveError.message : "Шаблон не сохранён";
      setFormError(text);
      toast.error(text);
    } finally { setSaving(false); }
  };
  const setActive = async (template: NotificationTemplateResponse, isActive: boolean) => {
    const updated = await m2Api.updateNotificationTemplate(template.code, { subjectTemplate: template.subjectTemplate, bodyTemplate: template.bodyTemplate, isActive });
    setTemplates((current) => current.map((item) => item.code === updated.code ? updated : item));
  };
  return <><DataTableShell meta={formatRussianCount(templates.length, ["шаблон", "шаблона", "шаблонов"])} title="Письма по событиям">{loading ? <ResourceState description="Подождите, шаблоны сейчас появятся." status="loading" title="Загружаем шаблоны" /> : templates.length === 0 ? <ResourceState description="Шаблоны появятся, когда администратор настроит письма по событиям." status="empty" title="Шаблонов писем пока нет" /> : <div className="table-scroll"><table className="data-table"><thead><tr><th>Событие</th><th>Тема</th><th>Состояние</th><th><span className="sr-only">Действия</span></th></tr></thead><tbody>{templates.map((template) => <tr key={template.code}><td><strong>{template.name}</strong></td><td>{template.subjectTemplate || "—"}</td><td><StatusBadge tone={template.isActive ? "success" : "neutral"}>{template.isActive ? "Включён" : "Отключён"}</StatusBadge></td><td><div className="table-actions"><IconButton icon="edit" label="Изменить шаблон" onClick={() => { setFormError(null); setEditing(template); }} />{template.isActive ? <IconButton icon="disable" label="Отключить" onClick={() => setDeactivating(template)} /> : <IconButton icon="enable" label="Включить" onClick={() => void setActive(template, true)} />}</div></td></tr>)}</tbody></table></div>}</DataTableShell><DialogForm busy={saving} description="Тема и текст уйдут получателю при этом событии. Можно вставить поля из списка ниже." error={formError} onOpenChange={(open) => { if (!open) setEditing(null); }} onSubmit={save} open={Boolean(editing)} size="lg" submitLabel="Сохранить шаблон" title={editing?.name ?? "Шаблон письма"}><label className="field-wide">Тема *<input autoFocus defaultValue={editing?.subjectTemplate} maxLength={300} name="subjectTemplate" required /></label><label className="field-wide">Текст<AutoTextarea defaultValue={editing?.bodyTemplate} maxLength={10000} name="bodyTemplate" required rows={8} /></label>{editing && editing.allowedVariables.length > 0 ? <p className="field-wide notification-template__variables">Можно вставить в письмо: {editing.allowedVariables.map((variable) => `{{${variable}}}`).join(", ")}</p> : null}</DialogForm><ConfirmationDialog confirmLabel="Отключить" description={deactivating ? <>Шаблон «{deactivating.name}» перестанет создавать новые письма для этого события.</> : null} onConfirm={async () => { if (deactivating) await setActive(deactivating, false); }} onOpenChange={(open) => { if (!open) setDeactivating(null); }} open={Boolean(deactivating)} title="Отключить шаблон?" /></>;
}

/** Справочники, которые больше нигде не используются и не показываются. */
const HIDDEN_REFERENCE_CATALOGS: ReadonlySet<string> = new Set(["guarantee-categories"]);

/** Где справочник используется — подсказка над его таблицей (17.11: «что это такое, не понимаю»). */
export const REFERENCE_CATALOG_USAGE: Readonly<Record<string, string>> = {
  "work-types": "Выбирают в задаче. По виду работ берётся цена из «Прайса» и строка в счёте.",
  manufacturers: "Выбирают в паспорте прибора. По производителю строится «Дерево приборов».",
  "equipment-models": "Модель в паспорте прибора. У каждой модели свой производитель.",
  "equipment-statuses": "Статус в паспорте прибора. По статусам — колонки доски «Приборы».",
  "task-statuses": "Этапы заявки — колонки доски «Задачи», слева направо в этом порядке.",
  "task-reasons": "Причина неисправности, которую инженер указывает при закрытии. По ней разрез в «Отчётах»."
};

function AdminReferencesPage() {
  const [catalogs, setCatalogs] = useState<readonly ReferenceCatalogDescriptor[]>([]);
  const [records, setRecords] = useState<readonly ReferenceCatalogValue[]>([]);
  const [relatedValues, setRelatedValues] = useState<Readonly<Record<string, readonly ReferenceCatalogValue[]>>>({});
  const [selectedKey, setSelectedKey] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingAttributes, setEditingAttributes] = useState<Record<string, string | number | boolean | null>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deactivating, setDeactivating] = useState<ReferenceCatalogValue | null>(null);
  // Удалить вид работ насовсем — руководителю и администратору (вторая встреча 18.11, 0075).
  const [canDelete, setCanDelete] = useState(false);
  const [deleting, setDeleting] = useState<ReferenceCatalogValue | null>(null);
  useEffect(() => { void m2Api.session().then((session) => setCanDelete(canDeleteWorkTypes(session.role))).catch(() => setCanDelete(false)); }, []);
  const selected = catalogs.find((catalog) => catalog.key === selectedKey) ?? catalogs[0];

  const loadCatalog = async (key: string, descriptors = catalogs) => {
    const descriptor = descriptors.find((catalog) => catalog.key === key);
    const relatedKeys = [...new Set(descriptor?.fields.map((field) => field.referenceCatalog).filter((value): value is string => Boolean(value)) ?? [])];
    const [values, ...related] = await Promise.all([m2Api.listCatalogValues(key), ...relatedKeys.map((relatedKey) => m2Api.listCatalogValues(relatedKey))]);
    setRecords(values);
    setRelatedValues((current) => ({ ...current, ...Object.fromEntries(relatedKeys.map((relatedKey, index) => [relatedKey, related[index] ?? []])) }));
  };

  useEffect(() => {
    m2Api.listCatalogs().then((loaded) => {
      // Категорию гарантии убрали из паспорта на встрече 16.11: справочник больше нигде не нужен.
      const items = loaded.filter((catalog) => !HIDDEN_REFERENCE_CATALOGS.has(catalog.key));
      setCatalogs(items);
      const first = items[0]?.key ?? "";
      setSelectedKey(first);
      if (first) return loadCatalog(first, items);
      return undefined;
    }).catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить справочники"));
  }, []);

  const selectCatalog = (key: string) => {
    setSelectedKey(key);
    setEditingId(null);
    setFormError(null);
    void loadCatalog(key).catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить список"));
  };

  const saveRecord = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const name = editingName.trim();
    const code = selected.codeRequired ? toTechnicalCode(name, records.map((record) => record.code ?? "")) : "";
    if (!name || (selected.codeRequired && !code)) return;
    setSaving(true); setFormError(null);
    try {
      const attributes = Object.fromEntries(selected.fields.filter((field) => !field.readOnly).map((field) => [field.key, editingAttributes[field.key] ?? null]));
      // Дубль модели у одного производителя база не примет (миграция 0039): говорим это сразу.
      if (selected.key === "equipment-models") {
        const manufacturerId = attributes.manufacturerId ?? null;
        const duplicate = duplicateModelRefusal(
          { ...(editingId && editingId !== "new" ? { id: editingId } : {}), name, manufacturerId },
          records,
          (relatedValues.manufacturers ?? []).find((value) => value.id === manufacturerId)?.name
        );
        if (duplicate) throw new Error(duplicate);
      }
      if (editingId === "new") await m2Api.createCatalogValue(selected.key, { ...(code ? { code } : {}), name, attributes });
      else if (editingId) await m2Api.updateCatalogValue(selected.key, editingId, referenceEditPayload(name, attributes));
      await loadCatalog(selected.key);
      setEditingId(null);
    } catch (writeError) {
      const text = writeError instanceof Error ? writeError.message : "Не получилось сохранить запись";
      setFormError(text);
      toast.error(text);
    } finally { setSaving(false); }
  };

  const beginCreate = () => {
    const maxOrder = records.reduce((max, record) => Math.max(max, Number(record.attributes.sortOrder) || 0), 0);
    setEditingId("new");
    setEditingName("");
    setEditingAttributes({ sortOrder: maxOrder + 10 });
    setFormError(null);
  };

  const beginEdit = (record: ReferenceCatalogValue) => {
    setFormError(null);
    setEditingId(record.id);
    setEditingName(record.name);
    setEditingAttributes({ ...record.attributes });
  };

  const moveRecord = async (record: ReferenceCatalogValue, direction: "up" | "down") => {
    if (!selected) return;
    try {
      const values = await m2Api.moveCatalogValue(selected.key, record.id, direction);
      setRecords(values);
    } catch (writeError) {
      toast.error(writeError instanceof Error ? writeError.message : "Не получилось изменить порядок");
    }
  };

  const removeRecord = async (record: ReferenceCatalogValue) => {
    if (!selected) return;
    try {
      await m2Api.removeCatalogValue(selected.key, record.id);
      await loadCatalog(selected.key);
    } catch (writeError) {
      toast.error(writeError instanceof Error ? writeError.message : "Не получилось скрыть запись");
    }
  };

  const deleteRecord = async (record: ReferenceCatalogValue) => {
    if (!selected) return;
    try {
      await m2Api.deleteWorkType(record.code ?? record.id);
      await loadCatalog(selected.key);
      toast.success(`«${record.name}» удалён`);
    } catch (writeError) {
      toast.error(writeError instanceof Error ? writeError.message : "Не получилось удалить вид работ");
    }
  };

  const reactivateRecord = async (record: ReferenceCatalogValue) => {
    if (!selected) return;
    try {
      await m2Api.updateCatalogValue(selected.key, record.id, { isActive: true });
      await loadCatalog(selected.key);
    } catch (writeError) {
      toast.error(writeError instanceof Error ? writeError.message : "Не получилось вернуть запись");
    }
  };

  // Столбец «Параметры» нужен, только если строки в нём различаются: «Требуются часы: нет» у всех — шум.
  const showParams = selected ? new Set(records.map((record) => referenceAttributesSummary(selected.fields, record.attributes, relatedValues))).size > 1 : false;
  return <>
    <div className="reference-admin-layout">
      <aside className="card reference-admin-nav" aria-label="Доступные справочники">
        <CardHeader meta={formatRussianCount(catalogs.length, ["справочник", "справочника", "справочников"])} title="Разделы" />
        <div>{catalogs.map((catalog) => <button aria-current={catalog.key === selected?.key ? "page" : undefined} className={catalog.key === selected?.key ? "reference-admin-nav__item reference-admin-nav__item--active" : "reference-admin-nav__item"} key={catalog.key} onClick={() => selectCatalog(catalog.key)} type="button"><span><strong>{catalog.label}</strong></span></button>)}</div>
      </aside>
      {selected ? <section className="card reference-admin-editor" aria-labelledby="reference-admin-title">
        <CardHeader action={<Button icon="plus" onClick={beginCreate}>Добавить запись</Button>} headingId="reference-admin-title" meta={[formatRussianCount(records.filter((record) => record.isActive).length, ["активная запись", "активные записи", "активных записей"]), records.some((record) => !record.isActive) ? formatRussianCount(records.filter((record) => !record.isActive).length, ["неактивная", "неактивные", "неактивных"]) : ""].filter(Boolean).join(" · ")} title={selected.label} />
        <div className="table-scroll table-cards table-cards--700"><table className="data-table reference-admin-table"><thead><tr><th scope="col">Наименование</th>{showParams ? <th scope="col">Параметры</th> : null}<th scope="col">Состояние</th><th scope="col"><span className="sr-only">Действия</span></th></tr></thead><tbody>{records.map((record, index) => {
          return <tr className={!record.isActive ? "reference-admin-table__inactive" : ""} key={record.id}>
            <td className="cell-wide" data-label="Наименование"><strong>{record.name}</strong>{record.isBuiltin ? <small>встроенное значение</small> : null}</td>
            {showParams ? <td className="muted cell-wide" data-label="Параметры">{referenceAttributesSummary(selected.fields, record.attributes, relatedValues)}</td> : null}
            <td data-label="Состояние">{record.isActive ? null : <StatusBadge tone="neutral">Скрыто</StatusBadge>}</td>
            <td><div className="reference-admin-actions">
              <IconButton icon="edit" label="Изменить" onClick={() => beginEdit(record)} />
              {/* Редкие действия — в меню «…» (UI/UX-разбор 19.11). У встроенного значения нет «Скрыть»
                  и «Удалить»: без него база не работает (миграция 0033). */}
              <RowMenu items={[
                ...(index > 0 ? [{ label: "Выше", icon: "moveUp" as const, onSelect: () => void moveRecord(record, "up") }] : []),
                ...(index < records.length - 1 ? [{ label: "Ниже", icon: "moveDown" as const, onSelect: () => void moveRecord(record, "down") }] : []),
                ...(!canHideReferenceValue(record) ? [] : record.isActive
                  ? [{ label: "Скрыть", icon: "hide" as const, onSelect: () => setDeactivating(record) }]
                  : [{ label: "Показать", icon: "show" as const, onSelect: () => void reactivateRecord(record) }]),
                ...(selected.key === "work-types" && canDelete && canHideReferenceValue(record) ? [{ label: "Удалить", icon: "trash" as const, danger: true, onSelect: () => setDeleting(record) }] : [])
              ]} label={`Ещё: ${record.name}`} />
            </div></td>
          </tr>;
        })}{records.length === 0 ? <tr><td className="cell-wide" colSpan={showParams ? 4 : 3}><ResourceState description="Нажмите «Добавить запись», чтобы значение появилось в заявках." status="empty" title={`В списке «${selected.label}» пока нет записей`} /></td></tr> : null}</tbody></table></div>
      </section> : null}
    </div>
    <DialogForm busy={saving} description="Запись появится в списке и будет доступна в заявках." error={formError} key={`${selected?.key ?? "catalog"}-${editingId ?? "closed"}`} onOpenChange={(open) => { if (!open) setEditingId(null); }} onSubmit={saveRecord} open={editingId !== null} submitLabel={editingId === "new" ? "Добавить запись" : "Сохранить изменения"} title={editingId === "new" ? `Добавить: ${selected?.label ?? "запись"}` : `Изменить: ${selected?.label ?? "запись"}`}><label className="field-wide">Наименование<input autoFocus onChange={(event) => setEditingName(event.target.value)} required value={editingName} /></label>{selected?.fields.filter((field) => !field.readOnly).map((field) => <label key={field.key}>{field.label}{field.type === "reference" && field.referenceCatalog ? <Select onChange={(event) => setEditingAttributes((current) => ({ ...current, [field.key]: event.target.value || null }))} required={field.required} value={String(editingAttributes[field.key] ?? "")}><option value="">Не выбрано</option>{(relatedValues[field.referenceCatalog] ?? []).filter((value) => value.isActive || isSelectedReference(value, editingAttributes[field.key])).map((value) => <option key={value.id} value={value.id}>{value.name}</option>)}</Select> : field.type === "boolean" ? <span className="field-check"><input checked={editingAttributes[field.key] === true} onChange={(event) => setEditingAttributes((current) => ({ ...current, [field.key]: event.target.checked }))} type="checkbox" /> Включено</span> : <input onChange={(event) => setEditingAttributes((current) => ({ ...current, [field.key]: field.type === "integer" || field.type === "number" ? (event.target.value === "" ? null : Number(event.target.value)) : event.target.value || null }))} required={field.required} type={field.type === "integer" || field.type === "number" ? "number" : "text"} value={String(editingAttributes[field.key] ?? "")} />}</label>)}</DialogForm>
    <ConfirmationDialog confirmLabel="Удалить" description={deleting ? <>«{deleting.name}» и его цены удалятся насовсем. Вид работ, который уже есть в задачах, плане ТО, счетах или КП, удалить нельзя — только скрыть.</> : null} onConfirm={async () => { if (deleting) await deleteRecord(deleting); }} onOpenChange={(open) => { if (!open) setDeleting(null); }} open={Boolean(deleting)} title="Удалить вид работ?" />
    <ConfirmationDialog confirmLabel="Скрыть" description={deactivating ? <>«{deactivating.name}» скроется из новых операций. Если запись уже используется, история сохранится.</> : null} onConfirm={async () => { if (deactivating) await removeRecord(deactivating); }} onOpenChange={(open) => { if (!open) setDeactivating(null); }} open={Boolean(deactivating)} title="Скрыть запись?" />
  </>;
}

function ReferencesWorkspace({ notificationTemplates = false }: { readonly notificationTemplates?: boolean }) {
  const [section, setSection] = useState<"catalogs" | "equipment" | "notifications">("catalogs");
  const tabItems = [
    { value: "catalogs" as const, label: "Списки значений" },
    { value: "equipment" as const, label: "Дерево приборов" },
    ...(notificationTemplates ? [{ value: "notifications" as const, label: "Шаблоны писем" }] : [])
  ];
  return <>
    <PageIntro description="Сервисные справочники и ветвление приборов: категория → производитель → название → S/N." title="Справочники" />
    <PageTabs<"catalogs" | "equipment" | "notifications">
      items={tabItems}
      label="Разделы справочников"
      onValueChange={setSection}
      value={section}
    />
    {section === "notifications" && notificationTemplates
      ? <NotificationTemplatesPage />
      : section === "equipment"
        ? <EquipmentTreePage />
        : <AdminReferencesPage />}
  </>;
}

function CustomersPage({ initialSiteId, initialSiteTab }: { readonly initialSiteId?: string | undefined; readonly initialSiteTab?: SitePageTab | undefined }) {
  // Страница клиента по ссылке (площадка в задаче, приборе, «Клиентах»), «Назад» — шагом истории.
  if (initialSiteId) return <SitePage {...(initialSiteTab ? { initialTab: initialSiteTab } : {})} onBack={() => window.history.back()} siteId={initialSiteId} />;
  return <CustomerReferencesPage />;
}

/** Колонки доски счетов: жизнь счёта слева направо (просьба 17.11 — счета по статусам). */
const INVOICE_BOARD_COLUMNS: readonly StatusBoardColumn[] = [
  { key: "draft", title: "Черновик", color: "#e07a2e" },
  { key: "issued", title: "Выставлен", color: "#7c5cc4" },
  { key: "transferred_to_1c", title: "Передан в 1С", color: "#1f8a52" },
  { key: "cancelled", title: "Отменён", color: "#8a9aa3" }
];

function FinancePage() {
  const [invoiceView, setInvoiceView] = useState<"board" | "list">("board");
  // Список счетов постранично (18.11), как письма и инженеры.
  const { pageSize: invoicePageSize, setPageSize: setInvoicePageSize } = usePageSize("invoices");
  const [invoicePageIndex, setInvoicePageIndex] = useState(0);
  const [invoices, setInvoices] = useState<readonly InvoiceApiRecord[]>([]);
  const [tasks, setTasks] = useState<readonly TaskApiRecord[]>([]);
  const [equipment, setEquipment] = useState<readonly EquipmentApiRecord[]>([]);
  const [payers, setPayers] = useState<readonly PayerOption[]>([]);
  const [selectedTaskIds, setSelectedTaskIds] = useState<readonly string[]>([]);
  const [payerId, setPayerId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [canCancelInvoices, setCanCancelInvoices] = useState(false);
  const [cancelling, setCancelling] = useState<InvoiceApiRecord | null>(null);
  // Открытый счёт: карточка живёт в своём файле, список остаётся как был.
  const [openInvoice, setOpenInvoice] = useState<InvoiceApiRecord | null>(null);
  // Задача входит только в один действующий счёт: уже выставленные не предлагаем (база тоже не пустит).
  const invoiceableTasks = tasksAvailableForInvoice(tasks, invoices);
  const selectedTasks = invoiceableTasks.filter((task) => selectedTaskIds.includes(task.id));
  // Плательщик — из задачи: прибор мог переехать уже после неё (0078, созвон 28.11).
  const inheritedPayerIds = taskPayerIds(selectedTasks, equipment);
  const inheritedPayerId = inheritedPayerIds.length === 1 ? inheritedPayerIds[0] : "";
  const payerOverridden = Boolean(inheritedPayerId && payerId && payerId !== inheritedPayerId);
  const reload = async () => {
    const [loadedInvoices, loadedTasks, loadedEquipment, loadedPayers] = await Promise.all([
      m2Api.listInvoices(), m2Api.listTasks("closed"), m2Api.listEquipment(), m2Api.listPayers()
    ]);
    setInvoices(loadedInvoices); setTasks(loadedTasks); setEquipment(loadedEquipment); setPayers(loadedPayers);
  };
  // Для свежего списка задач хватает счетов и закрытых задач: приборы и плательщиков не перечитываем.
  const reloadInvoiceTasks = async () => {
    const [loadedInvoices, loadedTasks] = await Promise.all([m2Api.listInvoices(), m2Api.listTasks("closed")]);
    setInvoices(loadedInvoices); setTasks(loadedTasks);
  };
  useEffect(() => {
    void reload()
      .catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось загрузить счета"))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { void m2Api.hasPermission("finance.write").then(setCanCancelInvoices).catch(() => setCanCancelInvoices(false)); }, []);
  // Задачу мог только что занять другой счёт: после обновления списка она уходит и из выбора.
  useEffect(() => {
    const available = new Set(invoiceableTasks.map((task) => task.id));
    setSelectedTaskIds((current) => current.every((id) => available.has(id)) ? current : current.filter((id) => available.has(id)));
  }, [tasks, invoices]);
  const openForm = () => {
    setFormError(null);
    setSelectedTaskIds([]);
    setPayerId("");
    setFormOpen(true);
    // Пока окно было закрыто, задачи могли попасть в другой счёт.
    void reloadInvoiceTasks().catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось обновить список задач"));
  };
  const closeForm = () => {
    setFormOpen(false);
    setSelectedTaskIds([]);
    setPayerId("");
  };
  const toggleTask = (taskId: string) => {
    const next = selectedTaskIds.includes(taskId) ? selectedTaskIds.filter((id) => id !== taskId) : [...selectedTaskIds, taskId];
    const selected = invoiceableTasks.filter((task) => next.includes(task.id));
    const nextPayers = taskPayerIds(selected, equipment);
    setSelectedTaskIds(next);
    const onlyPayer = nextPayers.length === 1 ? nextPayers[0] : undefined;
    setPayerId(onlyPayer ?? "");
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selectedTaskIds.length === 0) { setFormError("Выберите хотя бы одну закрытую задачу"); return; }
    if (inheritedPayerIds.length > 1) { setFormError("У выбранных задач разные плательщики — создайте отдельные счета"); return; }
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setFormError(null);
    try {
      await m2Api.createInvoice({
        taskIds: selectedTaskIds,
        ...(payerId ? { payerId } : {}),
        ...(payerOverridden ? { payerOverrideReason: String(data.get("payerOverrideReason") ?? "").trim() } : {})
      });
      await reload(); closeForm();
    } catch (createError) {
      const text = createError instanceof Error ? createError.message : "Не получилось создать счёт";
      setFormError(text);
      toast.error(text);
      // Список задач обновляем: занятые другим счётом из него уйдут.
      void reloadInvoiceTasks().catch(() => undefined);
    }
    finally { setSaving(false); }
  };
  const invoiceTone = (status: InvoiceApiRecord["status"]): StatusTone => status === "transferred_to_1c" ? "success" : status === "issued" ? "purple" : status === "cancelled" ? "neutral" : "warning";
  const invoiceLabel: Readonly<Record<InvoiceApiRecord["status"], string>> = { draft: "Черновик", issued: "Выставлен", transferred_to_1c: "Передан в 1С", cancelled: "Отменён" };
  const canCreateInvoice = selectedTaskIds.length > 0 && Boolean(payerId) && inheritedPayerIds.length <= 1;
  if (openInvoice) {
    return <InvoiceCardPage
      invoiceId={openInvoice.id}
      invoiceNumber={openInvoice.number}
      onBack={() => setOpenInvoice(null)}
      onChanged={() => void reloadInvoiceTasks().catch(() => undefined)}
    />;
  }
  const invoicePageShown = Math.min(invoicePageIndex, Math.max(0, Math.ceil(invoices.length / invoicePageSize) - 1));
  const invoicePage = invoices.slice(invoicePageShown * invoicePageSize, (invoicePageShown + 1) * invoicePageSize);
  return <><PageIntro actions={<Button icon="plus" onClick={openForm}>Выставить счёт</Button>} description="Выберите закрытые задачи — плательщик подставится из задачи. Если нужен другой, укажите причину." title="Счета" titleAside={<ViewSwitch items={[{ value: "board", label: "Доска" }, { value: "list", label: "Список" }]} label="Как показать счета" onValueChange={setInvoiceView} value={invoiceView} />} />
    <DialogForm busy={saving} description="Счёт создастся по выбранным закрытым задачам. Плательщик подставится из задачи." error={formError} onOpenChange={(open) => { if (open) openForm(); else closeForm(); }} onSubmit={submit} open={formOpen} submitDisabled={!canCreateInvoice} submitLabel="Создать счёт" title="Новый счёт">
      <div className="invoice-form">
        <div className="invoice-form__section">
          <span className="invoice-form__label" id="invoice-tasks-label">Закрытые задачи{invoiceableTasks.length > 0 ? " *" : ""}</span>
          {invoiceableTasks.length === 0
            ? <p className="invoice-form__empty">{tasks.length === 0
              ? "Закрытых задач для выставления счёта нет. Когда задача будет закрыта, она появится здесь."
              : "Все закрытые задачи уже есть в счетах. Задача снова появится здесь, если её счёт отменят."}</p>
            : <div aria-labelledby="invoice-tasks-label" className="workflow-task-picker" role="group">{invoiceableTasks.map((task) => <label key={task.id}><input checked={selectedTaskIds.includes(task.id)} onChange={() => toggleTask(task.id)} type="checkbox" /> <span><strong>{task.number}</strong> · {task.title}<small>{task.customer?.siteName ?? "Без площадки"}</small></span></label>)}</div>}
          {invoiceableTasks.length > 0 ? <p className="form-hint">{selectedTaskIds.length === 0 ? "Выберите хотя бы одну закрытую задачу." : selectedTaskIds.length === 1 ? "Выбрана 1 задача." : `Выбрано задач: ${selectedTaskIds.length}.`}</p> : null}
        </div>
        <label>Плательщик
          <Select disabled={selectedTaskIds.length === 0} onChange={(event) => setPayerId(event.target.value)} required={selectedTaskIds.length > 0} value={payerId}>
            <option value="">{selectedTaskIds.length === 0 ? "Сначала выберите задачу" : "Не выбран"}</option>
            {payers.map((payer) => <option key={payer.id} value={payer.id}>{payer.name}</option>)}
          </Select>
          {selectedTaskIds.length === 0 ? <span className="form-hint">Подставится из выбранной задачи.</span> : inheritedPayerIds.length > 1 ? <span className="form-hint">У выбранных задач разные плательщики — создайте отдельные счета.</span> : payerOverridden ? null : inheritedPayerId ? <span className="form-hint">Подставлен из задачи.</span> : null}
        </label>
        {payerOverridden ? <label>Почему другой плательщик *<AutoTextarea name="payerOverrideReason" required rows={2} /></label> : null}
      </div>
    </DialogForm>
    {invoiceView === "board" ? <StatusBoard<InvoiceApiRecord>
      columns={INVOICE_BOARD_COLUMNS}
      emptyText="Пусто"
      itemKey={(invoice) => invoice.id}
      label="Доска счетов"
      load={async (status, offset, limit) => localStatusPage(invoices, (invoice) => invoice.status === status, offset, limit)}
      onOpen={(invoice) => setOpenInvoice(invoice)}
      queryKey={`${loading ? "loading" : "ready"}:${invoices.map((invoice) => `${invoice.id}=${invoice.status}`).join(",")}`}
      renderCard={(invoice) => <>
        <span className="task-board-card__top">{invoice.number}</span>
        <strong>{invoice.payer.name}</strong>
        <span className="task-board-card__foot"><span className="task-board-card__due">от {formatTaskDate(invoice.createdAt)}</span></span>
      </>}
      renderLinks={(invoice) => <InvoiceTaskLinks invoice={invoice} tasks={tasks} />}
    /> : null}
    {invoiceView === "list" ? <section className="card card--table"><CardHeader meta={formatRussianCount(invoices.length, ["документ", "документа", "документов"])} title="Счета" />{loading && invoices.length === 0 ? <ResourceState description="Подождите, счета сейчас появятся." status="loading" title="Загружаем счета" /> : invoices.length === 0 ? <ResourceState description="Выставьте счёт по закрытой задаче — он появится в этом списке." status="empty" title="Счетов пока нет" /> : <div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Номер</th><th scope="col">Задачи</th><th scope="col">Плательщик</th><th scope="col">Статус</th>{canCancelInvoices ? <th scope="col"><span className="sr-only">Действия</span></th> : null}</tr></thead><tbody>{invoicePage.map((invoice) => <tr className="data-table__selectable" key={invoice.id} onClick={() => setOpenInvoice(invoice)}><td><strong>{invoice.number}</strong></td><td><InvoiceTaskLinks invoice={invoice} tasks={tasks} bare /></td><td>{invoice.payer.name}</td><td><StatusBadge tone={invoiceTone(invoice.status)}>{invoiceLabel[invoice.status]}</StatusBadge></td>{canCancelInvoices ? <td onClick={(event) => event.stopPropagation()}>{invoice.status === "draft" || invoice.status === "issued" ? <div className="table-actions"><Button className="button--compact" onClick={() => setCancelling(invoice)} variant="ghost">Отменить счёт</Button></div> : null}</td> : null}</tr>)}</tbody></table></div>}{invoices.length ? <RegistryPagination alwaysShow ariaLabel="Страницы счетов" onPageChange={setInvoicePageIndex} onPageSizeChange={(size) => { setInvoicePageSize(size); setInvoicePageIndex(0); }} pageIndex={invoicePageShown} pageSize={invoicePageSize} total={invoices.length} /> : null}</section> : null}
    {/* Счёт не удаляют, а отменяют (0024): он остаётся в списке, задачи можно выставить снова. */}
    <ConfirmationDialog cancelLabel="Не отменять" confirmLabel="Отменить счёт" description={cancelling ? <>Счёт {cancelling.number} останется в списке со статусом «Отменён», его задачи можно будет выставить в новый счёт. Вернуть отменённый счёт в работу нельзя.</> : null} onConfirm={async () => { if (!cancelling) return; await m2Api.cancelInvoice(cancelling.id); toast.success(`Счёт ${cancelling.number} отменён`); void reloadInvoiceTasks().catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Счёт отменён, но список не обновился. Обновите страницу.")); }} onOpenChange={(open) => { if (!open) setCancelling(null); }} open={Boolean(cancelling)} title={cancelling ? `Отменить счёт ${cancelling.number}?` : "Отменить счёт?"} /></>;
}

/** Задачи счёта ссылками: на доске — «Задачи: …» внизу карточки, в списке — просто номера. */
function InvoiceTaskLinks({ invoice, tasks, bare = false }: { readonly invoice: InvoiceApiRecord; readonly tasks: readonly TaskApiRecord[]; readonly bare?: boolean }) {
  if (!invoice.taskIds.length) return bare ? <>—</> : <small>Без задач</small>;
  const links = invoice.taskIds.map((id, index) => <React.Fragment key={id}>{index ? ", " : null}<EntityLink target={{ kind: "task", id }}>{tasks.find((task) => task.id === id)?.number ?? "задача"}</EntityLink></React.Fragment>);
  return bare ? <>{links}</> : <small>Задачи: {links}</small>;
}

function CoordinatorWorkspace({ view, taskRouteId, equipmentRouteId, entityRoute = {}, onReturnToEquipment, onTaskRouteChange, taskDrill, onOpenTasks }: {
  readonly entityRoute?: EntityRoute;
  readonly onReturnToEquipment?: () => void;
  readonly view: NavigationId;
  readonly taskRouteId: string | undefined;
  readonly equipmentRouteId?: string | undefined;
  readonly onTaskRouteChange: (taskId?: string, replace?: boolean) => void;
  /** Отбор, с которым пришли в задачи из отчёта. */
  readonly taskDrill?: TaskDrillDown | undefined;
  readonly onOpenTasks?: (drill: TaskDrillDown) => void;
}) {
  switch (view) {
    case "tasks": return <CoordinatorTasks initialDrill={taskDrill} initialTaskId={taskRouteId} {...(onReturnToEquipment ? { onReturnToEquipment } : {})} onTaskRouteChange={onTaskRouteChange} />;
    case "maintenance": return <MaintenancePlanPage />;
    case "equipment": return <EquipmentPage initialEquipmentId={equipmentRouteId} initialTab={entityRoute.equipmentTab} />;
    case "engineers": return <OperationsEngineersPage initialEngineerId={entityRoute.engineerId} initialTab={entityRoute.engineerTab} />;
    case "warehouse": return <OperationsWarehousePage initialPartId={entityRoute.partId} />;
    case "reservations": return <ReservationsPage />;
    case "notifications": return <NotificationsPage />;
    case "journals": return <JournalsPage />;
    case "reports": return <OperationsReportsPage {...(onOpenTasks ? { onOpenTasks } : {})} />;
    case "customers": return <CustomersPage initialSiteId={entityRoute.siteId} initialSiteTab={entityRoute.siteTab} />;
    case "references": return <ReferencesWorkspace />;
    case "finance": return <FinancePage />;
    case "price": return <PricePage />;
    case "quotes": return <QuotesPage />;
    case "import": return <ImportPage />;
    default: return <CoordinatorTasks initialDrill={taskDrill} initialTaskId={taskRouteId} {...(onReturnToEquipment ? { onReturnToEquipment } : {})} onTaskRouteChange={onTaskRouteChange} />;
  }
}

function AdminWorkspace({ view, taskRouteId, equipmentRouteId, entityRoute = {}, onReturnToEquipment, onTaskRouteChange, taskDrill, onOpenTasks }: {
  readonly entityRoute?: EntityRoute;
  readonly onReturnToEquipment?: () => void;
  readonly view: NavigationId;
  readonly taskRouteId: string | undefined;
  readonly equipmentRouteId?: string | undefined;
  readonly onTaskRouteChange: (taskId?: string, replace?: boolean) => void;
  readonly taskDrill?: TaskDrillDown | undefined;
  readonly onOpenTasks?: (drill: TaskDrillDown) => void;
}) {
  if (view === "access") return <AccessAdminPage />;
  if (view === "references") return <ReferencesWorkspace notificationTemplates />;
  return <CoordinatorWorkspace entityRoute={entityRoute} equipmentRouteId={equipmentRouteId} {...(onReturnToEquipment ? { onReturnToEquipment } : {})} {...(onOpenTasks ? { onOpenTasks } : {})} onTaskRouteChange={onTaskRouteChange} taskDrill={taskDrill} taskRouteId={taskRouteId} view={view} />;
}

function engineerDate(value: string | undefined): string {
  if (!value) return "Не указана";
  return formatDisplayDate(value) || value;
}

function engineerPeriod(from: string | undefined, to: string | undefined): string {
  if (!from && !to) return "Не указан";
  if (!from || !to || from === to) return engineerDate(from ?? to);
  return `${engineerDate(from)} — ${engineerDate(to)}`;
}

function engineerTaskCount(count: number): string {
  const mod100 = count % 100;
  const mod10 = count % 10;
  const noun = mod100 >= 11 && mod100 <= 14 ? "задач"
    : mod10 === 1 ? "задача"
      : mod10 >= 2 && mod10 <= 4 ? "задачи" : "задач";
  return `${count} ${noun}`;
}

function EngineerTaskCard({ task, onOpen }: {
  readonly task: EngineerTaskListItem;
  readonly onOpen: (id: string) => void;
}) {
  const equipment = [task.equipment.manufacturer, task.equipment.model].filter(Boolean).join(" ");
  const serial = task.equipment.serialNumber?.trim();
  return <button
    className={`mobile-task-card${task.isNew ? " mobile-task-card--new" : ""}`}
    onClick={() => onOpen(task.id)}
    type="button"
  >
    <div className="mobile-task-card__top">
      {/* Этап задачи говорит бейдж; отдельного чипа «Новая» нет — у статуса «Новая» он
          повторял бейдж слово в слово, а у «Назначена» противоречил ему. Новая задача
          по-прежнему выделена рамкой карточки (mobile-task-card--new). */}
      <div className="mobile-task-card__badges">
        <StatusBadge tone={taskStatusTone(task.status)}>{TASK_STATUS_LABELS[task.status] ?? "Статус"}</StatusBadge>
      </div>
      {task.isOverdue ? <span className="urgent-label">Просрочена</span> : task.priority === "urgent" ? <span className="urgent-label">Срочная</span> : null}
      {task.workModifier === "G" ? <span className="task-guarantee-mark">Гарантия</span> : null}
    </div>
    <div className="mobile-task-card__heading">
      <span className="mobile-task-card__number">{task.number}</span>
      <strong className="mobile-task-card__title">{task.title}</strong>
    </div>
    <div className="mobile-task-card__site">
      <strong>{task.site.name}</strong>
      {task.site.address ? <span>{task.site.address}</span> : null}
    </div>
    <dl className="mobile-task-card__meta">
      <div><dt>Период</dt><dd>{engineerPeriod(task.dates.periodFrom, task.dates.periodTo)}</dd></div>
      <div><dt>Вызов</dt><dd>{engineerDate(task.dates.call)}</dd></div>
      {task.dates.visit ? <div><dt>Выезд</dt><dd>{engineerDate(task.dates.visit)}</dd></div> : null}
      <div><dt>Прибор</dt><dd>{equipment || "Не указан"}{serial ? <span>S/N {serial}</span> : null}</dd></div>
    </dl>
  </button>;
}

// Этапы доски инженера: от назначения до закрытия. Закрытые видны всегда, отдельной колонкой.
const ENGINEER_BOARD_STATUSES: readonly ReferenceCatalogValue[] = (["assigned", "in_progress", "under_review", "closed"] as const).map((code, index) => ({
  id: code, code, name: TASK_STATUS_LABELS[code] ?? code, isActive: true,
  attributes: { sortOrder: index, ...(code === "closed" ? { isTerminal: true } : {}) }
}));

function EngineerTasks({ user, initialTaskId, onTaskRouteChange, onReturnToEquipment }: {
  readonly onReturnToEquipment?: () => void;
  readonly user: ApiSessionUser;
  readonly initialTaskId: string | undefined;
  readonly onTaskRouteChange: (taskId?: string, replace?: boolean) => void;
}) {
  const [page, setPage] = useState<EngineerTaskListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [view, setView] = useState<"board" | "list" | "calendar">("board");
  // Список задач постранично: раньше показывались только первые 20.
  const [listPageIndex, setListPageIndex] = useState(0);
  const { pageSize: listPageSize, setPageSize: setListPageSize } = usePageSize("engineer-tasks");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskCard, setTaskCard] = useState<TaskCardResponse | null>(null);
  const openRequest = useRef(0);
  const openInFlight = useRef<{ readonly id: string; readonly promise: Promise<void> } | null>(null);
  const openTask = (id: string, updateRoute = true): Promise<void> => {
    // Повторный клик по той же задаче, пока она грузится, не запускает вторую загрузку.
    // Обновление после действия (updateRoute = false) всегда грузит заново.
    if (updateRoute && openInFlight.current?.id === id) return openInFlight.current.promise;
    const promise = loadTaskCard(id, updateRoute).finally(() => {
      if (openInFlight.current?.promise === promise) openInFlight.current = null;
    });
    openInFlight.current = { id, promise };
    return promise;
  };
  const loadTaskCard = async (id: string, updateRoute: boolean) => {
    const request = ++openRequest.current;
    const previous = taskCard;
    setSelectedTaskId(id);
    if (previous?.task.id !== id) setTaskCard(null);
    if (updateRoute) onTaskRouteChange(id);
    try {
      const loaded = await m2Api.taskCard(id);
      if (request === openRequest.current) setTaskCard(loaded);
    } catch (loadError) {
      if (request !== openRequest.current) return;
      if (previous) {
        setSelectedTaskId(previous.task.id);
        setTaskCard(previous);
        if (updateRoute) onTaskRouteChange(previous.task.id, true);
      } else {
        setSelectedTaskId(null);
        setTaskCard(null);
        if (updateRoute) onTaskRouteChange(undefined, true);
      }
      throw loadError;
    }
  };
  const closeTask = () => {
    // Задачу открыли из паспорта прибора: возвращаемся в паспорт тем же шагом истории.
    if (onReturnToEquipment) { onReturnToEquipment(); return; }
    // Открыли ссылкой (со страницы прибора или инженера): «Назад» туда же.
    if (openedViaLink()) { openRequest.current += 1; openInFlight.current = null; window.history.back(); return; }
    openRequest.current += 1; openInFlight.current = null; setSelectedTaskId(null); setTaskCard(null); onTaskRouteChange();
  };
  // Ушли со страницы задач: незавершённые загрузки больше ничего не меняют.
  useEffect(() => () => { openRequest.current += 1; }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void m2Api.engineerTasks(listPageSize, listPageIndex * listPageSize).then((loaded) => {
      if (!active) return;
      // Задач стало меньше (переназначили, закрыли): с пустой последней страницы уходим на настоящую последнюю.
      const lastPage = Math.max(0, Math.ceil(loaded.total / listPageSize) - 1);
      if (loaded.items.length === 0 && loaded.total > 0 && lastPage < listPageIndex) {
        setListPageIndex(lastPage);
        return;
      }
      setPage(loaded);
    }).catch((loadError: unknown) => {
      if (active) setError(loadError instanceof Error ? loadError.message : "Не получилось загрузить задачи");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [reload, listPageIndex, listPageSize]);
  useEffect(() => {
    if (initialTaskId && initialTaskId === selectedTaskId) return;
    if (!initialTaskId) {
      openRequest.current += 1;
      openInFlight.current = null;
      setSelectedTaskId(null);
      setTaskCard(null);
      return;
    }
    void openTask(initialTaskId, false)
      .catch((loadError: unknown) => {
        setSelectedTaskId(null);
        setTaskCard(null);
        toast.error(loadError instanceof Error ? loadError.message : "Не получилось открыть задачу");
        // Не остаёмся на адресе задачи, которая не открылась: из паспорта назад в паспорт, иначе к задачам.
        onTaskRouteChange(undefined, true);
      });
  }, [initialTaskId]);
  if (selectedTaskId && !taskCard) {
    return <TaskCardLoading backLabel={taskBackLabel(Boolean(onReturnToEquipment))} onBack={closeTask} task={page?.items.find((item) => item.id === selectedTaskId)} />;
  }
  if (selectedTaskId && taskCard) {
    return <TaskCard
      backLabel={taskBackLabel(Boolean(onReturnToEquipment))}
      card={taskCard}
      onBack={closeTask}
      onChanged={async () => {
        setReload((value) => value + 1);
        await openTask(selectedTaskId, false);
      }}
      onOpenRelated={async (id) => { await openTask(id).catch((openError: unknown) => toast.error(openError instanceof Error ? openError.message : "Не получилось открыть задачу")); }}
    />;
  }
  const openFromList = (id: string) => void openTask(id).catch((loadError: unknown) => toast.error(loadError instanceof Error ? loadError.message : "Не получилось открыть задачу"));
  return <>
    <PageIntro title="Мои задачи" titleAside={<ViewSwitch items={[{ value: "board", label: "Доска" }, { value: "list", label: "Список" }, { value: "calendar", label: "Календарь" }]} label="Как показать задачи" onValueChange={(next) => { setView(next); setReload((value) => value + 1); }} value={view} />} />
    {view === "board" ? <TaskBoard
      engineers={[]}
      equipment={[]}
      loadColumn={async (status, offset, limit) => {
        // Инженер видит общий порядок, который расставил координатор, но сам его не меняет:
        // на его доске только его задачи, и перестановка среди них сбила бы общую доску.
        const page = await m2Api.tasksPage({ engineerId: user.id, status, sort: status === "closed" ? "updated_desc" : "deadline_asc", boardOrder: boardOrderFor(status), limit, offset });
        return { items: page.items, total: page.total };
      }}
      onMove={moveTaskOnBoard}
      onOpen={openFromList}
      engineerMode
      hideEngineer
      queryKey={`engineer#${reload}`}
      showCompleted
      statuses={ENGINEER_BOARD_STATUSES}
    /> : null}
    {view === "list" ? <section aria-busy={loading} aria-labelledby="engineer-task-list-title"><div className="section-heading"><div><h2 id="engineer-task-list-title">Назначенные выезды</h2></div>{page ? <span className="muted">{engineerTaskCount(page.total)}</span> : null}</div>
      {loading ? <div className="mobile-task-list" role="status"><span className="sr-only">Загрузка задач…</span><div className="mobile-task-skeleton" /><div className="mobile-task-skeleton" /></div> : null}
      {!loading && error ? <div className="mobile-task-error" role="alert"><strong>Список не загрузился</strong><span>{error}</span><Button onClick={() => setReload((value) => value + 1)} variant="secondary">Повторить</Button></div> : null}
      {!loading && !error && page?.items.length === 0 ? <ResourceState description="Когда координатор назначит задачу, она появится здесь." status="empty" title="Назначенных выездов пока нет" /> : null}
      {!loading && !error && page ? <div className="mobile-task-list">{page.items.map((task) => <EngineerTaskCard key={task.id} onOpen={openFromList} task={task} />)}</div> : null}
      {!error && page ? <RegistryPagination ariaLabel="Страницы списка задач" alwaysShow onPageChange={setListPageIndex} onPageSizeChange={(size) => { setListPageSize(size); setListPageIndex(0); }} pageIndex={listPageIndex} pageSize={listPageSize} total={page.total} /> : null}
    </section> : null}
    {/* Свои задачи по дням: что запланировано на неделю или месяц (встреча 16.11). */}
    {view === "calendar" ? <EngineerCalendar onOpenTask={openFromList} ownOnly /> : null}
  </>;
}

/** Менеджер-инициатор: свои заявки и уведомления о них (ТЗ, раздел 2). */
function InitiatorWorkspace({ view }: { readonly view: NavigationId }) {
  return view === "notifications" ? <NotificationsPage /> : <InitiatorRequests />;
}

function EngineerWorkspace({ view, user, taskRouteId, equipmentRouteId, entityRoute = {}, onReturnToEquipment, onTaskRouteChange }: {
  readonly entityRoute?: EntityRoute;
  readonly onReturnToEquipment?: () => void;
  readonly view: NavigationId;
  readonly user: ApiSessionUser;
  readonly taskRouteId: string | undefined;
  readonly equipmentRouteId?: string | undefined;
  readonly onTaskRouteChange: (taskId?: string, replace?: boolean) => void;
}) {
  switch (view) {
    case "tasks": return <EngineerTasks initialTaskId={taskRouteId} {...(onReturnToEquipment ? { onReturnToEquipment } : {})} onTaskRouteChange={onTaskRouteChange} user={user} />;
    case "equipment": return <EquipmentPage engineer initialEquipmentId={equipmentRouteId} initialTab={entityRoute.equipmentTab} />;
    case "notifications": return <NotificationsPage />;
    default: return <EngineerTasks initialTaskId={taskRouteId} {...(onReturnToEquipment ? { onReturnToEquipment } : {})} onTaskRouteChange={onTaskRouteChange} user={user} />;
  }
}

function WarehouseWorkspace({ view, entityRoute = {} }: { readonly view: NavigationId; readonly entityRoute?: EntityRoute }) {
  switch (view) {
    case "warehouse": return <OperationsWarehousePage initialPartId={entityRoute.partId} />;
    case "reservations": return <ReservationsPage />;
    case "notifications": return <NotificationsPage />;
    default: return <OperationsWarehousePage initialPartId={entityRoute.partId} />;
  }
}

function groupNavigation(items: readonly NavigationItem[]) {
  return items.reduce<Array<{ readonly label: string; readonly items: readonly NavigationItem[] }>>((groups, item) => {
    const existing = groups.find((group) => group.label === item.group);
    if (existing) {
      const index = groups.indexOf(existing);
      groups[index] = { ...existing, items: [...existing.items, item] };
      return groups;
    }
    groups.push({ label: item.group, items: [item] });
    return groups;
  }, []);
}

function appRoleForApiRole(role: string, accessRoleKey?: string): AppRole {
  const keys = [accessRoleKey, role];
  if (keys.includes("admin")) return "admin";
  if (keys.includes("engineer")) return "engineer";
  if (keys.includes("warehouse")) return "warehouse";
  // Менеджер-инициатор (и старое имя роли manager): свой простой экран заявок.
  if (keys.includes("initiator") || keys.includes("manager")) return "initiator";
  return "coordinator";
}

const navigationPermission: Partial<Record<NavigationId, string>> = {
  tasks: "tasks.read", maintenance: "tasks.assign", equipment: "equipment.read", engineers: "tasks.assign",
  warehouse: "warehouse.read", reservations: "warehouse.read", inventory: "warehouse.read", handoff: "warehouse.write",
  notifications: "notifications.read", journals: "audit.read", reports: "reports.read", customers: "references.read", references: "references.read", finance: "finance.read",
  // Перенос данных из 1С — то же право, что и завести прибор руками.
  price: "price.read", access: "users.read", import: "equipment.write"
};

function navigationForSession(role: AppRole, user: ApiSessionUser | null | undefined): readonly NavigationItem[] {
  const items = getRoleNavigation(role);
  return items.filter((item) => {
    if (!user?.permissions) return true;
    if (item.id === "access") return user.permissions.some((permission) => permission === "users.read" || permission === "roles.write");
    // Прайс смотрят и те, кто ведёт цены, и те, кто выставляет счета: так же устроено правило строк в базе.
    if (item.id === "price") return user.permissions.some((permission) => permission === "price.read" || permission === "finance.read");
    // КП видят те, кто видит деньги или ведёт договоры: так же устроено правило строк в базе (0009).
    if (item.id === "quotes") return user.permissions.some((permission) => permission === "finance.read" || permission === "contracts.write");
    return user.permissions.includes(navigationPermission[item.id] ?? "");
  });
}

function LoginPage({ onLogin }: { readonly onLogin: (user: ApiSessionUser) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setLoading(true); setError(null);
    try {
      onLogin(await m2Api.login(String(data.get("email") ?? ""), String(data.get("password") ?? "")));
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Не получилось войти");
    } finally {
      setLoading(false);
    }
  };
  return (
    <main className="login-page">
      <section aria-labelledby="login-title" className="login-card">
        <div className="login-brand">
          <span aria-hidden="true" className="brand-mark">МТ</span>
          <div>
            <strong>МедТехСервис</strong>
            <span>сервис медицинской техники</span>
          </div>
        </div>
        <header>
          <h1 id="login-title">Вход</h1>
          <p>Войдите, чтобы работать с заявками, приборами и складом.</p>
        </header>
        <form aria-busy={loading} onSubmit={submit}>
          {error ? <div className="form-error" role="alert">{error}</div> : null}
          <Field label="E-mail" required>
            <Input autoComplete="username" autoFocus disabled={loading} name="email" required type="email" />
          </Field>
          <Field label="Пароль" required>
            <Input autoComplete="current-password" disabled={loading} name="password" required type="password" />
          </Field>
          <Button busy={loading} busyLabel="Входим…" type="submit">Войти</Button>
        </form>
      </section>
    </main>
  );
}

/** Метки шага истории: раздел, паспорт прибора, задача, открытая из паспорта. */
type RouteState = {
  readonly view?: NavigationId;
  readonly equipmentId?: string;
  readonly fromEquipmentId?: string;
  /** Вкладка карточки прибора, открытой ссылкой (например, «План ТО» из плана ТО). */
  readonly equipmentTab?: EquipmentCardTab;
  /** Страница инженера и запчасти, открытые ссылкой (встреча 18.11). */
  readonly engineerId?: string;
  readonly engineerTab?: EngineerPageTab;
  readonly partId?: string;
  readonly siteId?: string;
  readonly siteTab?: SitePageTab;
  /** Карточку открыли ссылкой с другого экрана: её «Назад» возвращает на тот экран (встреча 18.11, вторая). */
  readonly viaLink?: boolean;
};

/** Карточка внутри раздела, открытая ссылкой: страница инженера, запчасти, вкладка прибора. */
interface EntityRoute {
  readonly engineerId?: string;
  readonly engineerTab?: EngineerPageTab;
  readonly partId?: string;
  readonly siteId?: string;
  readonly siteTab?: SitePageTab;
  readonly equipmentTab?: EquipmentCardTab;
}

function entityRouteFromState(state: RouteState | null): EntityRoute {
  if (!state) return {};
  return {
    ...(state.view === "engineers" && state.engineerId ? { engineerId: state.engineerId, ...(state.engineerTab ? { engineerTab: state.engineerTab } : {}) } : {}),
    ...(state.view === "warehouse" && state.partId ? { partId: state.partId } : {}),
    ...(state.view === "customers" && state.siteId ? { siteId: state.siteId, ...(state.siteTab ? { siteTab: state.siteTab } : {}) } : {}),
    ...(state.view === "equipment" && state.equipmentTab ? { equipmentTab: state.equipmentTab } : {})
  };
}

function currentRouteState(): RouteState | null {
  return typeof window === "undefined" ? null : window.history.state as RouteState | null;
}

/** Подпись «назад» у карточки задачи: туда, куда она вернёт. */
function taskBackLabel(fromEquipment: boolean): string {
  return fromEquipment ? "К прибору" : openedViaLink() ? "Назад" : "К задачам";
}

/** Текущую карточку открыли ссылкой: «Назад» — шаг истории на экран, откуда пришли, а не список раздела. */
function openedViaLink(): boolean {
  return currentRouteState()?.viaLink === true;
}

/** Обновление страницы открывает раздел по умолчанию: метки текущего шага истории сбрасываем. */
function resetRouteOnReload(): void {
  const navigationEntry = window.performance?.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
  if (navigationEntry?.type !== "reload") return;
  if (taskIdFromPathname(window.location.pathname)) window.history.replaceState(null, "", "/");
  else if (window.history.state) window.history.replaceState(null, "");
}

function App() {
  const [sessionUser, setSessionUser] = useState<ApiSessionUser | null | undefined>(undefined);
  const [profileOpen, setProfileOpen] = useState(false);
  const [role, setRole] = useState<AppRole>("coordinator");
  const [activeView, setActiveView] = useState<NavigationId>(getDefaultView("coordinator"));
  const [taskRouteId, setTaskRouteId] = useState<string | undefined>(() => {
    if (typeof window === "undefined") return undefined;
    // Обновление страницы возвращает на доску; карточку по ссылке (из письма) открываем как раньше.
    resetRouteOnReload();
    return taskIdFromPathname(window.location.pathname);
  });
  // Каждый клик по разделу в меню открывает его с начала (у задач это доска, а не список или карточка).
  const [navigationKey, setNavigationKey] = useState(0);
  // Паспорт прибора, в который вернуться «Назад» из задачи, открытой из паспорта.
  const [equipmentRouteId, setEquipmentRouteId] = useState<string | undefined>(() => {
    if (typeof window === "undefined" || taskIdFromPathname(window.location.pathname)) return undefined;
    // После обновления страницы меток уже нет: откроется раздел по умолчанию, как и у задач.
    const state = currentRouteState();
    return state?.view === "equipment" ? state.equipmentId : undefined;
  });
  // Текущая задача открыта из паспорта: кнопка «назад» ведёт в паспорт и подписана «К прибору».
  const [fromEquipmentId, setFromEquipmentId] = useState<string | undefined>(() => currentRouteState()?.fromEquipmentId);
  // Страница инженера, запчасти или вкладка прибора, открытые ссылкой.
  const [entityRoute, setEntityRoute] = useState<EntityRoute>(() => taskIdFromPathname(window.location.pathname) ? {} : entityRouteFromState(currentRouteState()));
  const navigation = navigationForSession(role, sessionUser);
  const groups = groupNavigation(navigation);
  const activeItem = navigation.find((item) => item.id === activeView) ?? navigation[0];
  // Для «Назад» и «Вперёд» браузера: обработчик подписан один раз и сам свежих значений не видит.
  const routeContext = useRef<{ readonly activeView: NavigationId; readonly views: readonly NavigationId[]; readonly defaultView: NavigationId }>({ activeView, views: [], defaultView: getDefaultView(role) });
  routeContext.current = { activeView, views: navigation.map((item) => item.id), defaultView: navigation[0]?.id ?? getDefaultView(role) };
  // Адрес, с которого только что ушли на другую задачу: если она не откроется, вернёмся туда шагом назад.
  const taskStepFrom = useRef<string | null>(null);

  useEffect(() => {
    m2Api.session().then((user) => {
      const nextRole = appRoleForApiRole(user.role, user.accessRoleKey);
      const nextNavigation = navigationForSession(nextRole, user);
      setSessionUser(user);
      setRole(nextRole);
      const stateView = currentRouteState()?.view;
      setActiveView(taskRouteId && nextNavigation.some((item) => item.id === "tasks") ? "tasks"
        : equipmentRouteId && nextNavigation.some((item) => item.id === "equipment") ? "equipment"
          : entityRoute.engineerId && nextNavigation.some((item) => item.id === "engineers") ? "engineers"
            : entityRoute.partId && nextNavigation.some((item) => item.id === "warehouse") ? "warehouse"
              : entityRoute.siteId && nextNavigation.some((item) => item.id === "customers") ? "customers"
          // Вернулись в приложение кнопкой «Назад» с другого сайта: открываем раздел этого шага.
          : stateView && nextNavigation.some((item) => item.id === stateView) ? stateView
            : nextNavigation[0]?.id ?? getDefaultView(nextRole));
    }).catch((error: unknown) => {
      if (error instanceof M2ApiError && error.status === 401) setSessionUser(null);
      else setSessionUser(null);
    });
  }, []);

  useEffect(() => {
    const restoreRoute = () => {
      taskStepFrom.current = null;
      const taskId = taskIdFromPathname(window.location.pathname);
      const state = currentRouteState();
      setFromEquipmentId(taskId ? state?.fromEquipmentId : undefined);
      if (taskId) {
        setEquipmentRouteId(undefined);
        setEntityRoute({});
        setTaskRouteId(taskId);
        // С другой страницы (инженер, прибор) назад в задачу: раздел задач открываем заново.
        if (routeContext.current.activeView !== "tasks") setNavigationKey((value) => value + 1);
        setActiveView("tasks");
        return;
      }
      setTaskRouteId(undefined);
      setEntityRoute(entityRouteFromState(state));
      if (state?.view === "equipment" && state.equipmentId) {
        setEquipmentRouteId(state.equipmentId);
        setActiveView("equipment");
        setNavigationKey((value) => value + 1);
        return;
      }
      setEquipmentRouteId(undefined);
      // Раздел этого шага; у первого шага и после обновления страницы это раздел по умолчанию.
      const { activeView: currentView, views, defaultView } = routeContext.current;
      const view = state?.view && views.includes(state.view) ? state.view : defaultView;
      // Из карточки задачи назад к задачам: доска остаётся как была, с фильтрами.
      if (view === "tasks" && currentView === "tasks") return;
      setActiveView(view);
      setNavigationKey((value) => value + 1);
    };
    window.addEventListener("popstate", restoreRoute);
    return () => window.removeEventListener("popstate", restoreRoute);
  }, []);

  // Отбор, с которым открыли задачи из отчёта. Живёт до следующего перехода по меню.
  const [taskDrill, setTaskDrill] = useState<TaskDrillDown | undefined>(undefined);
  const navigate = (id: NavigationId) => {
    setActiveView(id);
    setTaskDrill(undefined);
    setEquipmentRouteId(undefined);
    setEntityRoute({});
    setNavigationKey((value) => value + 1);
    setTaskRouteId(undefined);
    setFromEquipmentId(undefined);
    taskStepFrom.current = null;
    // Каждый раздел своим шагом истории, чтобы «Назад» и «Вперёд» вели по разделам. Повторный клик шаг не добавляет.
    const state = currentRouteState();
    // У первого шага и после обновления страницы меток нет: на нём раздел по умолчанию.
    const shownView = state?.view ?? routeContext.current.defaultView;
    if (window.location.pathname === "/" && shownView === id && !state?.equipmentId && !state?.engineerId && !state?.partId && !state?.siteId) return;
    window.history.pushState({ view: id }, "", "/");
  };

  // Ссылки между карточками (встреча 18.11): каждый переход — новый шаг истории, «Назад» возвращает.
  const viewIds = navigation.map((item) => item.id);
  const entityViews: Readonly<Record<EntityTarget["kind"], NavigationId>> = { task: "tasks", engineer: "engineers", equipment: "equipment", part: "warehouse", site: "customers" };
  const entityNav: EntityNavigation = {
    can: (kind) => viewIds.includes(entityViews[kind]),
    open: (target) => {
      taskStepFrom.current = null;
      setTaskDrill(undefined);
      setFromEquipmentId(undefined);
      if (target.kind === "task") {
        setEquipmentRouteId(undefined);
        setEntityRoute({});
        if (routeContext.current.activeView !== "tasks") setNavigationKey((value) => value + 1);
        setActiveView("tasks");
        setTaskRouteId(target.id);
        window.history.pushState({ viaLink: true }, "", taskPathname(target.id));
        return;
      }
      setTaskRouteId(undefined);
      if (target.kind === "equipment") {
        setEquipmentRouteId(target.id);
        setEntityRoute(target.tab ? { equipmentTab: target.tab } : {});
        window.history.pushState({ view: "equipment", equipmentId: target.id, ...(target.tab ? { equipmentTab: target.tab } : {}), viaLink: true }, "", "/");
      } else if (target.kind === "engineer") {
        setEquipmentRouteId(undefined);
        setEntityRoute({ engineerId: target.id, ...(target.tab ? { engineerTab: target.tab } : {}) });
        window.history.pushState({ view: "engineers", engineerId: target.id, ...(target.tab ? { engineerTab: target.tab } : {}), viaLink: true }, "", "/");
      } else if (target.kind === "site") {
        setEquipmentRouteId(undefined);
        setEntityRoute({ siteId: target.id });
        window.history.pushState({ view: "customers", siteId: target.id, viaLink: true }, "", "/");
      } else {
        setEquipmentRouteId(undefined);
        setEntityRoute({ partId: target.id });
        window.history.pushState({ view: "warehouse", partId: target.id, viaLink: true }, "", "/");
      }
      setActiveView(entityViews[target.kind]);
      setNavigationKey((value) => value + 1);
      window.scrollTo(0, 0);
      document.querySelector(".main-shell")?.scrollTo?.(0, 0);
    }
  };

  const openTasksFromReport = (drill: TaskDrillDown) => {
    navigate("tasks");
    setTaskDrill(drill);
  };

  // «К прибору»: открываем паспорт новым шагом истории, не полагаясь на прошлые шаги браузера.
  const returnToEquipment = fromEquipmentId ? () => {
    window.history.pushState({ view: "equipment", equipmentId: fromEquipmentId }, "", "/");
    taskStepFrom.current = null;
    setTaskRouteId(undefined);
    setEquipmentRouteId(fromEquipmentId);
    setFromEquipmentId(undefined);
    setActiveView("equipment");
    setNavigationKey((value) => value + 1);
  } : undefined;

  const changeTaskRoute = (taskId?: string, replace = false) => {
    const pathname = taskId ? taskPathname(taskId) : "/";
    setTaskRouteId(taskId);
    if (replace) {
      // Задача не открылась. Её шаг истории только что добавлен: уходим с него назад,
      // прошлая задача вернётся вместе с меткой паспорта, лишнего шага не останется.
      if (taskStepFrom.current === pathname) {
        taskStepFrom.current = null;
        window.history.back();
        return;
      }
      // Задача из паспорта не открылась: паспорт — предыдущий шаг истории, возвращаемся в него.
      if (!taskId && currentRouteState()?.fromEquipmentId) {
        window.history.back();
        return;
      }
      if (window.location.pathname === pathname) return;
      setFromEquipmentId(undefined);
      window.history.replaceState(taskId ? null : { view: "tasks" }, "", pathname);
      return;
    }
    taskStepFrom.current = null;
    if (window.location.pathname === pathname) return;
    // Новый шаг истории без метки паспорта: обычная задача, «назад» ведёт к задачам.
    setFromEquipmentId(undefined);
    taskStepFrom.current = window.location.pathname;
    window.history.pushState(taskId ? null : { view: "tasks" }, "", pathname);
  };

  // Выход: следующий пользователь начинает с раздела по умолчанию, а не с последнего экрана прошлого.
  const resetRoute = () => {
    taskStepFrom.current = null;
    setTaskRouteId(undefined);
    setEquipmentRouteId(undefined);
    setFromEquipmentId(undefined);
    setEntityRoute({});
    window.history.replaceState(null, "", "/");
  };

  const acceptLogin = (user: ApiSessionUser) => {
    const nextRole = appRoleForApiRole(user.role, user.accessRoleKey);
    const nextNavigation = navigationForSession(nextRole, user);
    setSessionUser(user);
    setRole(nextRole);
    setActiveView(nextNavigation[0]?.id ?? getDefaultView(nextRole));
  };

  if (sessionUser === undefined) {
    return <main className="login-page"><div className="session-loading" role="status"><Icon name="clock" /><span>Проверяем вход…</span></div></main>;
  }
  if (sessionUser === null) return <LoginPage onLogin={acceptLogin} />;

  return (
    <AppShell
      activeId={activeItem?.id}
      currentPageLabel={activeItem?.label}
      groups={groups}
      onLogout={() => { void m2Api.logout().finally(() => { resetRoute(); setSessionUser(null); }); }}
      onNavigate={navigate}
      onOpenProfile={() => setProfileOpen(true)}
      userMeta={sessionUser.accessRoleName ?? roleLabels[role]}
      userName={sessionUser.fullName}
    >
      <ProfileDialog fullName={sessionUser.fullName} onOpenChange={setProfileOpen} open={profileOpen} roleName={sessionUser.accessRoleName ?? roleLabels[role]} />
      <EntityNavProvider value={entityNav}>
      {navigation.length === 0 ? <ResourceState description="У вашей роли нет рабочих разделов. Попросите администратора открыть доступ." status="empty" title="Нет доступных разделов" /> : null}
      {navigation.length > 0 && role === "coordinator" ? <CoordinatorWorkspace entityRoute={entityRoute} equipmentRouteId={equipmentRouteId} key={navigationKey} onOpenTasks={openTasksFromReport} taskDrill={taskDrill} {...(returnToEquipment ? { onReturnToEquipment: returnToEquipment } : {})} onTaskRouteChange={changeTaskRoute} taskRouteId={taskRouteId} view={activeView} /> : null}
      {navigation.length > 0 && role === "engineer" ? <EngineerWorkspace entityRoute={entityRoute} equipmentRouteId={equipmentRouteId} key={navigationKey} {...(returnToEquipment ? { onReturnToEquipment: returnToEquipment } : {})} onTaskRouteChange={changeTaskRoute} taskRouteId={taskRouteId} user={sessionUser} view={activeView} /> : null}
      {navigation.length > 0 && role === "warehouse" ? <WarehouseWorkspace entityRoute={entityRoute} key={navigationKey} view={activeView} /> : null}
      {navigation.length > 0 && role === "initiator" ? <InitiatorWorkspace key={navigationKey} view={activeView} /> : null}
      {navigation.length > 0 && role === "admin" ? <AdminWorkspace entityRoute={entityRoute} equipmentRouteId={equipmentRouteId} key={navigationKey} onOpenTasks={openTasksFromReport} taskDrill={taskDrill} {...(returnToEquipment ? { onReturnToEquipment: returnToEquipment } : {})} onTaskRouteChange={changeTaskRoute} taskRouteId={taskRouteId} view={activeView} /> : null}
      </EntityNavProvider>
    </AppShell>
  );
}

export { App };
