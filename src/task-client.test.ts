import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { taskClientPlan, taskPayerIds } from "./task-client.js";

const device = { siteId: "home", payerId: "p1" };
const home = { siteId: "home", siteName: "Своя", payerId: "p9" };
const other = { siteId: "other", siteName: "Другая", payerId: "p2" };

describe("площадка и плательщик новой задачи (созвон 28.11)", () => {
  it("без клиента всё из прибора, прибор не меняется", () => {
    assert.deepEqual(taskClientPlan({ device, deviceMoved: false }), { siteId: "home", payerId: "p1", otherSite: false, needsReason: false });
  });

  it("клиент своей площадки не меняет плательщика прибора", () => {
    assert.deepEqual(taskClientPlan({ device, client: home, deviceMoved: false }), { siteId: "home", payerId: "p1", otherSite: false, needsReason: false });
  });

  it("клиент другой площадки меняет только задачу", () => {
    assert.deepEqual(taskClientPlan({ device, client: other, deviceMoved: false }), {
      siteId: "other", payerId: "p2", otherSite: true, needsReason: false, autoReason: "Клиент задачи: Другая"
    });
  });

  it("у другой площадки нет плательщика: остаётся плательщик прибора, причина не нужна", () => {
    assert.deepEqual(taskClientPlan({ device, client: { siteId: "other", siteName: "Другая" }, deviceMoved: false }), {
      siteId: "other", payerId: "p1", otherSite: true, needsReason: false
    });
  });

  it("с отметкой «Прибор переехал» площадка и плательщик записываются в прибор", () => {
    assert.deepEqual(taskClientPlan({ device, client: other, deviceMoved: true }), {
      siteId: "other", payerId: "p2", deviceSiteId: "other", devicePayerId: "p2", otherSite: true, needsReason: false
    });
  });

  it("отметка не действует, если клиент снова со своей площадки", () => {
    assert.deepEqual(taskClientPlan({ device, client: home, deviceMoved: true }), { siteId: "home", payerId: "p1", otherSite: false, needsReason: false });
  });

  it("плательщик, выбранный руками, требует причину, а прибор не меняет", () => {
    assert.deepEqual(taskClientPlan({ device, client: home, payerId: "p3", deviceMoved: false }), {
      siteId: "home", payerId: "p3", otherSite: false, needsReason: true
    });
    assert.deepEqual(taskClientPlan({ device, client: other, payerId: "p3", deviceMoved: true }), {
      siteId: "other", payerId: "p3", deviceSiteId: "other", devicePayerId: "p2", otherSite: true, needsReason: true
    });
  });

  it("на другой площадке можно вернуть плательщика прибора без причины", () => {
    assert.deepEqual(taskClientPlan({ device, client: other, payerId: "p1", deviceMoved: false }), {
      siteId: "other", payerId: "p1", otherSite: true, needsReason: false
    });
  });

  it("прибору без площадки и плательщика они записываются при создании задачи", () => {
    assert.deepEqual(taskClientPlan({ device: {}, client: other, deviceMoved: false }), {
      siteId: "other", payerId: "p2", deviceSiteId: "other", devicePayerId: "p2", otherSite: false, needsReason: false
    });
    assert.deepEqual(taskClientPlan({ device: { siteId: "home" }, payerId: "p3", deviceMoved: false }), {
      siteId: "home", payerId: "p3", devicePayerId: "p3", otherSite: false, needsReason: false
    });
  });
});

describe("плательщик счёта (0078)", () => {
  const equipment = [{ id: "e1", payerId: "p1" }, { id: "e2", payerId: "p2" }];

  it("берётся из задачи, даже если прибор уже у другого плательщика", () => {
    assert.deepEqual(taskPayerIds([{ payerId: "p1", equipmentId: "e2" }, { payerId: "p1", equipmentId: "e1" }], equipment), ["p1"]);
  });

  it("у задачи без плательщика — из прибора", () => {
    assert.deepEqual(taskPayerIds([{ equipmentId: "e2" }], equipment), ["p2"]);
    assert.deepEqual(taskPayerIds([{ equipmentId: "e3" }], equipment), []);
  });

  it("разные плательщики видны сразу", () => {
    assert.deepEqual(taskPayerIds([{ payerId: "p1", equipmentId: "e1" }, { payerId: "p2", equipmentId: "e1" }], equipment), ["p1", "p2"]);
  });
});

describe("форма новой задачи", () => {
  it("меняет прибор только при создании задачи, а не при выборе клиента", async () => {
    const app = await readFile(new URL("./App.tsx", import.meta.url), "utf8");
    const form = app.slice(app.indexOf("function TaskCreationForm("), app.indexOf("export function TaskMailThread("));
    const submit = form.indexOf("const submit = async");
    assert.ok(submit > 0);
    assert.doesNotMatch(form.slice(0, submit), /changeEquipmentAssignment/u);
    assert.match(form.slice(submit), /changeEquipmentAssignment/u);
    assert.doesNotMatch(form, /прибор переедет на эту площадку/u);
  });
});
