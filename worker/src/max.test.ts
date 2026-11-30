import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { toDomainId, toIsoDateTime, type BusinessEvent } from "./domain.js";
import { MaxClient, maxConfiguration, MaxDeliveryChannel, MaxUserIdResponder, maxText, MAX_UPDATES_INTERVAL_MS, PostgresMaxEventDeliveryPlanner, type MaxHttp, type MaxHttpRequest, type MaxHttpResponse } from "./max.js";
import { ChannelDeliveryError, type ChannelDeliveryCommand } from "./outbox.js";

const TOKEN = "max-test-token-000000000000";
const config = { botToken: TOKEN, apiBaseUrl: "https://platform-api2.max.ru", timeoutMs: 5_000 };
const sent = { status: 200, body: { message: { body: { mid: "mid.1" } } } };

const command: ChannelDeliveryCommand = {
  idempotencyKey: "task_engineer_assigned:t1:1:max:u1",
  eventCode: "task_engineer_assigned",
  recipientUserId: "u1",
  channel: "max",
  recipientAddress: "77000111",
  subject: "По задаче З-000007 назначен <инженер>",
  body: "Вам назначена задача.\n\nКарточка задачи: https://crm.example.test/tasks/t1",
  taskId: "t1"
};

type Call = { readonly url: string; readonly init: MaxHttpRequest };
function fakeHttp(responses: ReadonlyArray<MaxHttpResponse | Error>, calls: Call[] = []): MaxHttp {
  let index = 0;
  return async (url, init) => {
    calls.push({ url, init });
    const response = responses[Math.min(index, responses.length - 1)]!;
    index += 1;
    if (response instanceof Error) throw response;
    return response;
  };
}
const bodyOf = (call: Call | undefined): Record<string, unknown> => JSON.parse(call?.init.body ?? "{}") as Record<string, unknown>;
const channelWith = (http: MaxHttp) => new MaxDeliveryChannel(new MaxClient(config, http), { publicAppUrl: "https://crm.example.test/" });

async function failure(promise: Promise<unknown>): Promise<ChannelDeliveryError> {
  try { await promise; } catch (error) { assert.ok(error instanceof ChannelDeliveryError); return error; }
  assert.fail("ожидалась ошибка доставки");
}

describe("MAX: отправка", () => {
  it("шлёт сообщение с кнопкой, токен только в заголовке", async () => {
    const calls: Call[] = [];
    const receipt = await channelWith(fakeHttp([sent], calls)).deliver(command);
    assert.equal(receipt.providerMessageId, "max:77000111:mid.1");
    assert.equal(calls[0]?.url, "https://platform-api2.max.ru/messages?user_id=77000111&disable_link_preview=true");
    assert.equal(calls[0]?.init.headers.authorization, TOKEN);
    assert.ok(!calls[0]?.url.includes(TOKEN));
    assert.deepEqual(bodyOf(calls[0]), {
      text: "<b>По задаче З-000007 назначен &lt;инженер&gt;</b>\n\nВам назначена задача.",
      format: "html",
      attachments: [{ type: "inline_keyboard", payload: { buttons: [[{ type: "link", text: "Открыть задачу", url: "https://crm.example.test/tasks/t1" }]] } }]
    });
  });

  it("кладовщику кнопку на задачу не ставит", async () => {
    const calls: Call[] = [];
    await channelWith(fakeHttp([sent], calls)).deliver({ ...command, eventCode: "stock_reservation_created" });
    assert.equal(bodyOf(calls[0]).attachments, undefined);
  });

  it("если кнопку не приняли, отправляет текст со ссылкой", async () => {
    const calls: Call[] = [];
    await channelWith(fakeHttp([{ status: 400, body: {} }, sent], calls)).deliver(command);
    assert.equal(calls.length, 2);
    assert.equal(bodyOf(calls[1]).attachments, undefined);
    assert.match(String(bodyOf(calls[1]).text), /tasks\/t1/u);
  });

  it("ошибки различает: что повторять, а что нет", async () => {
    const cases: ReadonlyArray<readonly [MaxHttpResponse | Error, string, boolean]> = [
      [{ status: 429, body: {} }, "max_temporary_failure", true],
      [{ status: 503, body: undefined }, "max_temporary_failure", true],
      [{ status: 401, body: {} }, "max_bot_token_rejected", true],
      [{ status: 403, body: { code: "chat.denied" } }, "max_user_rejected", false],
      [{ status: 404, body: {} }, "max_user_rejected", false],
      [{ status: 200, body: { success: false, code: "not.found" } }, "max_user_rejected", false],
      [Object.assign(new Error(TOKEN), { code: "UNABLE_TO_GET_ISSUER_CERT_LOCALLY" }), "max_certificate_untrusted", true],
      [Object.assign(new Error(TOKEN), { code: "SELF_SIGNED_CERT_IN_CHAIN" }), "max_certificate_untrusted", true],
      [Object.assign(new Error(TOKEN), { code: "ECONNREFUSED" }), "max_connection_failed", true],
      [Object.assign(new Error(TOKEN), { code: "MAX_TIMEOUT" }), "max_delivery_outcome_unknown", false],
      [Object.assign(new Error(TOKEN), { code: "ECONNRESET" }), "max_delivery_outcome_unknown", false]
    ];
    for (const [response, code, retry] of cases) {
      const error = await failure(channelWith(fakeHttp([response])).deliver(command));
      assert.equal(error.diagnosticCode, code);
      assert.equal(error.retryAllowed, retry, code);
      assert.ok(!error.message.includes(TOKEN));
    }
  });

  it("ответ 200 без номера сообщения не повторяет: иначе будет дубль", async () => {
    assert.deepEqual(await channelWith(fakeHttp([{ status: 200, body: {} }])).deliver(command), {});
  });

  it("длинный текст укладывает в предел MAX и не рвёт разметку", () => {
    const text = maxText("Тема", "<&>".repeat(1_500));
    assert.ok(text.length <= 4_000);
    assert.match(text, /^<b>Тема<\/b>/u);
    assert.doesNotMatch(text.replace(/&(?:amp|lt|gt|quot);/gu, ""), /&/u);
  });

  it("неверный номер и чужой канал не отправляет", async () => {
    const calls: Call[] = [];
    const channel = channelWith(fakeHttp([sent], calls));
    assert.equal((await failure(channel.deliver({ ...command, recipientAddress: "-5" }))).diagnosticCode, "max_invalid_user_id");
    assert.equal((await failure(channel.deliver({ ...command, channel: "telegram" }))).diagnosticCode, "max_channel_mismatch");
    assert.equal(calls.length, 0);
  });
});

describe("MAX: настройки", () => {
  const pem = "-----BEGIN CERTIFICATE-----\nTUlJQg==\n-----END CERTIFICATE-----\n";

  it("по умолчанию новый адрес API, сертификат — из base64", () => {
    assert.deepEqual(maxConfiguration({ MAX_BOT_TOKEN: TOKEN, MAX_API_BASE_URL: "", MAX_TIMEOUT_MS: "", MAX_CA_CERT_BASE64: "" }), {
      botToken: TOKEN, apiBaseUrl: "https://platform-api2.max.ru", timeoutMs: 15_000
    });
    assert.equal(maxConfiguration({ MAX_BOT_TOKEN: TOKEN, MAX_CA_CERT_BASE64: Buffer.from(pem).toString("base64") }).caCertificate, pem);
  });

  it("ошибки в настройках видны при запуске и не содержат токен", () => {
    assert.throws(() => maxConfiguration({}), /MAX_BOT_TOKEN is required/u);
    assert.throws(() => maxConfiguration({ MAX_BOT_TOKEN: "коротко" }), (error: Error) => /invalid format/u.test(error.message) && !error.message.includes("коротко"));
    assert.throws(() => maxConfiguration({ MAX_BOT_TOKEN: TOKEN, MAX_API_BASE_URL: "http://platform-api2.max.ru" }), /https/u);
    assert.throws(() => maxConfiguration({ MAX_BOT_TOKEN: TOKEN, MAX_CA_CERT_BASE64: "bm90LWEtY2VydA==" }), /PEM/u);
    assert.throws(() => maxConfiguration({ MAX_BOT_TOKEN: TOKEN, MAX_TIMEOUT_MS: "10" }), /MAX_TIMEOUT_MS/u);
  });
});

describe("MAX: кому писать", () => {
  const event: BusinessEvent = {
    id: toDomainId("00000000-0000-4000-8000-000000000001"),
    idempotencyKey: "task_engineer_assigned:t1:1",
    eventCode: "task_engineer_assigned",
    eventVersion: 1,
    aggregateType: "task",
    aggregateId: toDomainId("00000000-0000-4000-8000-000000000002"),
    occurredAt: toIsoDateTime("2026-11-30T10:00:00.000Z"),
    payload: {}
  };
  const row = (address: string, user: string) => ({
    recipient_user_id: user, recipient_address: address, recipient_name: "Иванов", subject_template: "Задача {{taskNumber}}",
    body_template: "Срок до {{periodTo}}: {{taskUrl}}", allowed_variables: ["taskNumber", "periodTo", "taskUrl"], task_id: "t1",
    variables: { taskNumber: "З-000007", periodTo: "2026-12-05" }
  });

  it("берёт план MAX, подставляет данные и пропускает неверный номер", async () => {
    const queries: string[] = [];
    const planner = new PostgresMaxEventDeliveryPlanner({
      executeSql: async (text: string) => { queries.push(text); return { rows: [row("77000111", "u1"), row("@ivanov", "u2")] }; }
    }, "https://crm.example.test/");
    const commands = await planner.plan(event);
    assert.match(queries[0] ?? "", /load_max_event_plan/u);
    assert.equal(commands.length, 1);
    assert.equal(commands[0]?.channel, "max");
    assert.equal(commands[0]?.subject, "Задача З-000007");
    assert.equal(commands[0]?.body, "Срок до 05.12.2026: https://crm.example.test/tasks/t1");
    assert.match(commands[0]?.idempotencyKey ?? "", /max/u);
  });
});

describe("MAX: бот отвечает номером", () => {
  const started = (userId: number, isBot = false) => ({ update_type: "bot_started", chat_id: 1, user: { user_id: userId, is_bot: isBot } });
  const wrote = (userId: number, text: string, chatType = "dialog") => ({
    update_type: "message_created",
    message: { sender: { user_id: userId, is_bot: false }, recipient: { chat_type: chatType }, body: { text } }
  });

  it("один ответ человеку: после «Начать» или /start, с кнопкой «Скопировать номер»", async () => {
    const calls: Call[] = [];
    const updates = { status: 200, body: { updates: [started(77000111), wrote(77000111, "/start"), wrote(5, "Здравствуйте"), wrote(6, "/start", "chat"), started(7, true)], marker: 42 } };
    const responder = new MaxUserIdResponder(new MaxClient(config, fakeHttp([updates, sent, { status: 200, body: { updates: [], marker: 43 } }], calls)));
    assert.equal(await responder.poll(1_000), 1);
    assert.equal(calls.length, 2);
    assert.match(calls[0]?.url ?? "", /\/updates\?limit=100&timeout=0&types=bot_started%2Cmessage_created$/u);
    assert.equal(calls[0]?.init.body, undefined);
    assert.match(String(bodyOf(calls[1]).text), /77000111/u);
    assert.deepEqual(bodyOf(calls[1]).attachments, [{ type: "inline_keyboard", payload: { buttons: [[{ type: "clipboard", text: "Скопировать номер", payload: "77000111" }]] } }]);

    // Раньше срока не спрашивает, потом продолжает с того же места.
    assert.equal(await responder.poll(1_000 + MAX_UPDATES_INTERVAL_MS - 1), 0);
    assert.equal(calls.length, 2);
    await responder.poll(1_000 + MAX_UPDATES_INTERVAL_MS);
    assert.match(calls[2]?.url ?? "", /marker=42$/u);
  });
});
