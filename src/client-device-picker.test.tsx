import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { CLIENT_DEVICES_LIMIT, filterClientSites, toggleClientDevice } from "./ClientDevicePicker.js";
import type { SiteOption } from "./customer-selection.js";
import type { EquipmentApiRecord } from "./m2-api.js";

const site = (id: string, name: string, address = "", isActive = true): SiteOption => ({ id, name, address, isActive, type: "medical_facility", contacts: [], payers: [] });
const device = (id: string) => ({ id }) as EquipmentApiRecord;

describe("новая задача по клиенту (созвон 28.11)", () => {
  const sites = [site("s2", "НОКБ", "Нижний Новгород"), site("s1", "ГКБ № 1", "Москва"), site("s3", "Закрытая", "Москва", false)];

  it("площадки по алфавиту, без отключённых, поиск по названию и адресу", () => {
    assert.deepEqual(filterClientSites(sites, "", "").map((item) => item.id), ["s1", "s2"]);
    assert.deepEqual(filterClientSites(sites, "нижний", "").map((item) => item.id), ["s2"]);
    assert.deepEqual(filterClientSites(sites, "гкб москва", "").map((item) => item.id), ["s1"]);
  });

  it("выбранная площадка не пропадает при поиске", () => {
    assert.deepEqual(filterClientSites(sites, "нижний", "s1").map((item) => item.id), ["s1", "s2"]);
  });

  it("первый отмеченный прибор основной; если его снять, основным станет следующий", () => {
    const two = toggleClientDevice(toggleClientDevice([], device("e2")), device("e1"));
    assert.deepEqual(two.map((item) => item.id), ["e2", "e1"]);
    assert.deepEqual(toggleClientDevice(two, device("e2")).map((item) => item.id), ["e1"]);
  });

  it("предел приборов совпадает с базой: основной и 50 дополнительных", async () => {
    const migration = await readFile(new URL("../supabase/migrations/0077_task_extra_equipment.sql", import.meta.url), "utf8");
    assert.match(migration, /не больше 50 дополнительных приборов/u);
    assert.equal(CLIENT_DEVICES_LIMIT, 51);
  });
});
