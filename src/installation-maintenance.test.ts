import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { assertAnnualMaintenancePlan } from "./domain/maintenance-plan.js";
import { addMonths, isInstallationTask, maintenancePeriodsAfter, mergeMaintenanceYear, parseMaintenanceMonths } from "./installation-maintenance.js";

describe("плановые ТО после инсталляции (созвон 28.11)", () => {
  it("инсталляция — основной или дополнительный вид работ", () => {
    assert.equal(isInstallationTask({ workTypeCode: "installation" }), true);
    assert.equal(isInstallationTask({ workTypeCode: "repair", extraWorkTypeCodes: ["installation"] }), true);
    assert.equal(isInstallationTask({ workTypeCode: "deinstallation" }), false);
  });

  it("через полгода — два ТО за год по две недели", () => {
    assert.deepEqual(maintenancePeriodsAfter("2026-11-30", 6), [
      { periodFrom: "2027-05-30", periodTo: "2027-06-13" },
      { periodFrom: "2027-11-30", periodTo: "2027-12-14" }
    ]);
  });

  it("раз в год — одно, раз в два года — одно ближайшее", () => {
    assert.deepEqual(maintenancePeriodsAfter("2026-11-30", 12).map((item) => item.periodFrom), ["2027-11-30"]);
    assert.deepEqual(maintenancePeriodsAfter("2026-11-30", 24).map((item) => item.periodFrom), ["2028-11-30"]);
  });

  it("каждый месяц — не больше пяти ТО на календарный год, как в плане", () => {
    const periods = maintenancePeriodsAfter("2026-12-15", 1);
    assert.equal(periods.filter((item) => item.periodFrom.startsWith("2027")).length, 5);
  });

  it("день месяца не перескакивает на следующий месяц", () => {
    assert.equal(addMonths("2026-08-31", 6), "2027-02-28");
    assert.equal(addMonths("2027-08-31", 6), "2028-02-29");
    assert.equal(addMonths("2026-11-30", 3), "2027-02-28");
  });

  it("период — целое число месяцев от 1 до 60", () => {
    assert.equal(parseMaintenanceMonths(" 6 "), 6);
    for (const value of ["", "0", "61", "2.5", "шесть"]) assert.equal(parseMaintenanceMonths(value), null);
  });

  it("прежний план остаётся, пересекающееся ТО пропускается", () => {
    const existing = [{ year: 2027, status: "generated", periodFrom: "2027-06-10", periodTo: "2027-06-20", assignedEngineerId: "e1", comment: "с датчиком" }];
    const merged = mergeMaintenanceYear(existing, maintenancePeriodsAfter("2026-11-30", 6));
    assert.deepEqual(merged.added.map((item) => item.periodFrom), ["2027-11-30"]);
    assert.deepEqual(merged.skipped.map((item) => item.periodFrom), ["2027-05-30"]);
    assert.deepEqual(merged.periods[0], { periodFrom: "2027-06-10", periodTo: "2027-06-20", assignedEngineerId: "e1", comment: "с датчиком" });
    assert.doesNotThrow(() => assertAnnualMaintenancePlan({ equipmentId: "eq", year: 2027, periods: merged.periods }));
  });

  it("если в году уже пять ТО, новые не добавляются", () => {
    const existing = [1, 3, 5, 7, 9].map((month) => ({ year: 2027, status: "planned", periodFrom: `2027-0${month}-01`, periodTo: `2027-0${month}-10` }));
    const merged = mergeMaintenanceYear(existing, [{ periodFrom: "2027-11-30", periodTo: "2027-12-14" }]);
    assert.equal(merged.added.length, 0);
    assert.equal(merged.periods.length, 5);
  });

  it("окно открывается после приёма работ, период берётся из справочника моделей", async () => {
    const app = await readFile(new URL("./App.tsx", import.meta.url), "utf8");
    assert.match(app, /isInstallationTask\(task\)/u);
    const api = await readFile(new URL("./m2-api.ts", import.meta.url), "utf8");
    assert.match(api, /key: "maintenanceMonths", label: "Период ТО, месяцев"/u);
    assert.match(api, /patch\.maintenance_months = attributes\.maintenanceMonths/u);
  });
});
