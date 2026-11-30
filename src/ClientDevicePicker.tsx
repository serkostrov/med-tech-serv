import { useEffect, useMemo, useState } from "react";
import type { SiteOption } from "./customer-selection.js";
import { equipmentOptionTitle, filterEquipmentOptions } from "./equipment-options.js";
import { m2Api, type EquipmentApiRecord } from "./m2-api.js";
import { Button, Select, toast } from "./ui.js";

/**
 * Новая задача «по клиенту» (созвон с заказчиком 28.11.2026, 03:27–07:36): по договору с больницей
 * идут не от прибора, а от клиента, и в задаче сразу несколько его приборов.
 */

/** Основной прибор и 50 дополнительных: столько же пускает база (0077). */
export const CLIENT_DEVICES_LIMIT = 51;
const SITE_SEARCH_FROM = 10;
const DEVICE_SEARCH_FROM = 8;

/** Площадки по названию и адресу; выбранная остаётся в списке при любом поиске. */
export function filterClientSites(sites: readonly SiteOption[], query: string, selectedId: string): readonly SiteOption[] {
  const tokens = query.toLocaleLowerCase("ru-RU").split(/\s+/u).filter(Boolean);
  return sites
    .filter((site) => site.isActive)
    .filter((site) => site.id === selectedId || tokens.every((token) => `${site.name} ${site.address}`.toLocaleLowerCase("ru-RU").includes(token)))
    .sort((left, right) => left.name.localeCompare(right.name, "ru"));
}

/** Отметить или снять прибор. Порядок — как отмечали: первый отмеченный в задаче основной. */
export function toggleClientDevice(selected: readonly EquipmentApiRecord[], device: EquipmentApiRecord): readonly EquipmentApiRecord[] {
  return selected.some((item) => item.id === device.id)
    ? selected.filter((item) => item.id !== device.id)
    : [...selected, device];
}

export function ClientSiteField({ sites, value, onChange }: {
  readonly sites: readonly SiteOption[];
  readonly value: string;
  readonly onChange: (siteId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const searchable = sites.filter((site) => site.isActive).length >= SITE_SEARCH_FROM;
  const shown = filterClientSites(sites, searchable ? query : "", value);
  return <div className="engineer-select-field field-wide">
    <span className="engineer-select-field__label">Площадка клиента *</span>
    {searchable ? <input aria-label="Поиск площадки" autoComplete="off" className="engineer-picker-search__input" onChange={(event) => setQuery(event.target.value)} placeholder="Название или адрес" type="search" value={query} /> : null}
    <Select aria-label="Площадка клиента" onChange={(event) => onChange(event.target.value)} value={value}>
      <option value="">Не выбрана</option>
      {shown.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}
    </Select>
    {searchable && query && shown.length === (value ? 1 : 0) ? <small className="form-hint">Ничего не нашли. Проверьте название.</small> : null}
  </div>;
}

export function ClientDevicePicker({ siteId, selected, onChange }: {
  readonly siteId: string;
  readonly selected: readonly EquipmentApiRecord[];
  readonly onChange: (devices: readonly EquipmentApiRecord[]) => void;
}) {
  const [devices, setDevices] = useState<readonly EquipmentApiRecord[] | null>(null);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");

  useEffect(() => {
    setDevices(null);
    setQuery("");
    if (!siteId) return;
    let current = true;
    void m2Api.equipmentPage({ site: siteId, limit: 200 })
      .then((page) => { if (current) { setDevices(page.items); setTotal(page.total); } })
      .catch((error: unknown) => {
        if (!current) return;
        setDevices([]);
        toast.error(error instanceof Error ? error.message : "Не получилось загрузить приборы клиента");
      });
    return () => { current = false; };
  }, [siteId]);

  const shown = useMemo(() => filterEquipmentOptions(devices ?? [], query, 200).items, [devices, query]);
  const selectedIds = new Set(selected.map((device) => device.id));
  const allShown = shown.length > 0 && shown.every((device) => selectedIds.has(device.id));

  const apply = (next: readonly EquipmentApiRecord[]) => {
    if (next.length > CLIENT_DEVICES_LIMIT) {
      toast.warning(`Приборов в задаче может быть не больше ${CLIENT_DEVICES_LIMIT}: для остальных создайте ещё одну задачу`);
      return;
    }
    onChange(next);
  };

  if (!siteId) return <p className="equipment-picker__hint field-wide">Сначала выберите площадку клиента.</p>;
  if (devices === null) return <p className="equipment-picker__hint field-wide" role="status">Загружаем приборы…</p>;
  if (devices.length === 0) return <p className="equipment-picker__hint field-wide">На этой площадке приборов нет. Добавьте их в разделе «Приборы» или начните задачу по прибору.</p>;

  return <div className="client-devices field-wide">
    <div className="client-devices__head">
      <span className="equipment-picker__label">Приборы *{selected.length ? ` · выбрано ${selected.length}` : ""}</span>
      <Button onClick={() => apply(allShown
        ? selected.filter((device) => !shown.some((item) => item.id === device.id))
        : [...selected, ...shown.filter((device) => !selectedIds.has(device.id))])} type="button" variant="secondary">{allShown ? "Снять все" : "Выбрать все"}</Button>
    </div>
    {devices.length >= DEVICE_SEARCH_FROM ? <input aria-label="Поиск среди приборов клиента" autoComplete="off" className="engineer-picker-search__input" onChange={(event) => setQuery(event.target.value)} placeholder="Модель или S/N" type="search" value={query} /> : null}
    {shown.length === 0 ? <p className="equipment-picker__hint">Ничего не нашли. Проверьте модель или S/N.</p> : <div aria-label="Приборы клиента" className="workflow-task-picker" role="group">
      {shown.map((device) => <label key={device.id}>
        <input checked={selectedIds.has(device.id)} onChange={() => apply(toggleClientDevice(selected, device))} type="checkbox" />
        <span>{equipmentOptionTitle(device)}<small>S/N {device.serialNumber}{device.statusName ? ` · ${device.statusName}` : ""}{selected.length > 1 && selected[0]?.id === device.id ? " · основной" : ""}</small></span>
      </label>)}
    </div>}
    {selected.length > 1 ? <p className="equipment-picker__hint">Счётчик, план ТО и плательщик — по основному прибору, его отмечают первым.</p> : null}
    {total > devices.length ? <p className="equipment-picker__hint">Показано {devices.length} из {total}. Остальные приборы добавьте в карточке задачи.</p> : null}
  </div>;
}
