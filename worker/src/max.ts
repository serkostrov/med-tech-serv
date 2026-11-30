import { request } from "node:https";
import { rootCertificates } from "node:tls";
import { renderNotificationTemplate, taskLinkSuitsRecipient, type BusinessEvent } from "./domain.js";
import {
  ChannelDeliveryError,
  channelDeliveryIdempotencyKey,
  reservationIdFromEvent,
  type ChannelDeliveryCommand,
  type ChannelDeliveryReceipt,
  type DeliveryChannel,
  type EventDeliveryPlanner,
  type OutboxSqlExecutor
} from "./outbox.js";
import { telegramHtmlText } from "./telegram.js";

/**
 * Уведомления в мессенджер MAX (созвон с заказчиком 28.11.2026, миграция 0082).
 * API: https://dev.max.ru/docs-api (сверено 30.11.2026). Токен передаётся только в заголовке
 * Authorization, адрес API — platform-api2.max.ru. Его сертификат выдан Минцифры, поэтому
 * корневой сертификат Минцифры передаётся службе в MAX_CA_CERT_BASE64. Доверяем ему только
 * в запросах к MAX: почта, база и хранилище проверяются как раньше.
 */
export interface MaxConfiguration {
  readonly botToken: string;
  readonly apiBaseUrl: string;
  readonly timeoutMs: number;
  /** Дополнительный корневой сертификат (PEM) только для запросов к MAX. */
  readonly caCertificate?: string;
}

export interface MaxHttpRequest {
  readonly method: "GET" | "POST";
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
  readonly timeoutMs: number;
}
export interface MaxHttpResponse { readonly status: number; readonly body: unknown }
export type MaxHttp = (url: string, init: MaxHttpRequest) => Promise<MaxHttpResponse>;

const DEFAULT_API_BASE_URL = "https://platform-api2.max.ru";
const USER_ID = /^\d{1,19}$/u;
const MESSAGE_LIMIT = 4000;
const CERTIFICATE = /^-----BEGIN CERTIFICATE-----[\s\S]+-----END CERTIFICATE-----\s*$/u;

/**
 * Оформление общее с Telegram: заголовок жирным, ссылка на задачу — кнопкой. У MAX предел 4000
 * символов вместе с разметкой. Укорачиваем исходный текст, а не готовую разметку: иначе
 * обрезанный тег или «&am» испортил бы сообщение.
 */
export function maxText(subject: string, body: string, taskUrl?: string): string {
  let text = telegramHtmlText(subject, body, taskUrl);
  for (let limit = 3_500; text.length > MESSAGE_LIMIT && limit > 0; limit -= 250) {
    text = telegramHtmlText(subject, `${body.slice(0, limit)}…`, taskUrl);
  }
  return text;
}

export function isValidMaxUserId(value: string): boolean {
  return USER_ID.test(value.trim());
}

export function maxConfiguration(environment: NodeJS.ProcessEnv): MaxConfiguration {
  const botToken = environment.MAX_BOT_TOKEN?.trim();
  if (!botToken) throw new Error("MAX_BOT_TOKEN is required when MAX notifications are enabled");
  // Формат токена в документации не описан: проверяем только то, без чего заголовок не собрать.
  if (!/^[\x21-\x7e]{20,}$/u.test(botToken)) throw new Error("MAX_BOT_TOKEN has an invalid format");
  const apiBaseUrl = (environment.MAX_API_BASE_URL?.trim() || DEFAULT_API_BASE_URL).replace(/\/$/u, "");
  if (new URL(apiBaseUrl).protocol !== "https:") throw new Error("MAX_API_BASE_URL must use https");
  const timeoutMs = Number(environment.MAX_TIMEOUT_MS?.trim() || "15000");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 5_000 || timeoutMs > 100_000) {
    throw new Error("MAX_TIMEOUT_MS must be from 5000 to 100000");
  }
  const encoded = environment.MAX_CA_CERT_BASE64?.replace(/\s+/gu, "");
  if (!encoded) return { botToken, apiBaseUrl, timeoutMs };
  const caCertificate = Buffer.from(encoded, "base64").toString("utf8");
  if (!CERTIFICATE.test(caCertificate)) throw new Error("MAX_CA_CERT_BASE64 must be a base64-encoded PEM certificate");
  return { botToken, apiBaseUrl, timeoutMs, caCertificate };
}

/** Запрос через node:https: у встроенного fetch нельзя задать сертификат для одного адреса. */
export function maxHttp(caCertificate?: string): MaxHttp {
  return (url, init) => new Promise((resolve, reject) => {
    const outgoing = request(url, {
      method: init.method,
      headers: { ...init.headers, ...(init.body === undefined ? {} : { "content-length": Buffer.byteLength(init.body).toString() }) },
      ...(caCertificate ? { ca: [...rootCertificates, caCertificate] } : {})
    }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("error", reject);
      response.on("end", () => {
        let body: unknown;
        try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { body = undefined; }
        resolve({ status: response.statusCode ?? 0, body });
      });
    });
    outgoing.setTimeout(init.timeoutMs, () => outgoing.destroy(Object.assign(new Error("timeout"), { code: "MAX_TIMEOUT" })));
    outgoing.on("error", reject);
    outgoing.end(init.body);
  });
}

/** Запрос точно не ушёл: соединения или доверенного сертификата нет, повтор безопасен. */
const NOT_SENT = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "EHOSTUNREACH", "ENETUNREACH"]);
const UNTRUSTED = /CERT|SELF_SIGNED|UNABLE_TO_(GET|VERIFY)/u;

export class MaxClient {
  public constructor(
    private readonly configuration: MaxConfiguration,
    private readonly http: MaxHttp = maxHttp(configuration.caCertificate)
  ) {}

  /** Отправка сообщения сотруднику. Токен есть только в заголовке и в ошибки не попадает. */
  public send(userId: string, payload: Readonly<Record<string, unknown>>): Promise<MaxHttpResponse> {
    return this.call("POST", `/messages?user_id=${encodeURIComponent(userId)}&disable_link_preview=true`, payload);
  }

  public updates(marker: number | undefined): Promise<MaxHttpResponse> {
    const query = new URLSearchParams({ limit: "100", timeout: "0", types: "bot_started,message_created" });
    if (marker !== undefined) query.set("marker", String(marker));
    return this.call("GET", `/updates?${query.toString()}`);
  }

  private async call(method: "GET" | "POST", path: string, payload?: Readonly<Record<string, unknown>>): Promise<MaxHttpResponse> {
    try {
      return await this.http(`${this.configuration.apiBaseUrl}${path}`, {
        method,
        headers: {
          authorization: this.configuration.botToken,
          ...(payload ? { "content-type": "application/json" } : {})
        },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
        timeoutMs: this.configuration.timeoutMs
      });
    } catch (error) {
      const code = (error as { code?: unknown } | undefined)?.code;
      if (typeof code === "string") {
        if (UNTRUSTED.test(code)) throw new ChannelDeliveryError("max_certificate_untrusted");
        if (NOT_SENT.has(code)) throw new ChannelDeliveryError("max_connection_failed");
      }
      // Таймаут или обрыв: сообщение могло дойти, повтор дал бы дубль.
      if (method === "POST") throw new ChannelDeliveryError("max_delivery_outcome_unknown", false);
      throw new ChannelDeliveryError("max_connection_failed");
    }
  }
}

function failDelivery(status: number): never {
  if (status === 429 || status >= 500) throw new ChannelDeliveryError("max_temporary_failure");
  if (status === 401) throw new ChannelDeliveryError("max_bot_token_rejected");
  // 400/403/404: сотрудник не запускал бота, остановил его или номер неверный. Повтор не поможет.
  throw new ChannelDeliveryError("max_user_rejected", false);
}

/** Ошибка бывает и с кодом 200: признак успеха — номер сообщения в ответе. */
function messageId(response: MaxHttpResponse): string | undefined {
  const body = response.body as { readonly success?: unknown; readonly message?: { readonly body?: { readonly mid?: unknown } } } | undefined;
  if (response.status !== 200 || body?.success === false) return undefined;
  const mid = body?.message?.body?.mid;
  return typeof mid === "string" && mid ? mid : undefined;
}

function isRefused(response: MaxHttpResponse): boolean {
  return response.status === 200 && (response.body as { readonly success?: unknown } | undefined)?.success === false;
}

export class MaxDeliveryChannel implements DeliveryChannel {
  public readonly code = "max" as const;
  private readonly publicAppUrl: string | undefined;

  public constructor(private readonly client: MaxClient, options: { readonly publicAppUrl?: string } = {}) {
    this.publicAppUrl = options.publicAppUrl?.replace(/\/$/u, "");
  }

  public async deliver(command: ChannelDeliveryCommand): Promise<ChannelDeliveryReceipt> {
    if (command.channel !== this.code) throw new ChannelDeliveryError("max_channel_mismatch");
    if (!isValidMaxUserId(command.recipientAddress)) throw new ChannelDeliveryError("max_invalid_user_id", false);
    const userId = command.recipientAddress.trim();
    const taskUrl = command.taskId && this.publicAppUrl && taskLinkSuitsRecipient(command.eventCode)
      ? `${this.publicAppUrl}/tasks/${encodeURIComponent(command.taskId)}`
      : undefined;
    const send = (withButton: boolean) => this.client.send(userId, {
      text: maxText(command.subject, command.body, withButton ? taskUrl : undefined),
      format: "html",
      ...(withButton && taskUrl
        ? { attachments: [{ type: "inline_keyboard", payload: { buttons: [[{ type: "link", text: "Открыть задачу", url: taskUrl }]] } }] }
        : {})
    });
    let response = await send(true);
    // Кнопку могли не принять (например, адрес не публичный): тогда ссылка остаётся в тексте.
    if (response.status === 400 && taskUrl) response = await send(false);
    const id = messageId(response);
    if (id) return { providerMessageId: `max:${userId}:${id}` };
    if (isRefused(response)) throw new ChannelDeliveryError("max_user_rejected", false);
    // Ответ 200 без номера: сообщение принято, но ответ не такой, как в документации. Повтор дал бы дубль.
    if (response.status === 200) return {};
    return failDelivery(response.status);
  }
}

function requiredText(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== "string" || !value.trim()) throw new Error(`PostgreSQL вернул некорректное поле плана MAX ${key}`);
  return value;
}

/** Планировщик MAX: адресаты из load_max_event_plan, те же шаблоны, что у почты. */
export class PostgresMaxEventDeliveryPlanner implements EventDeliveryPlanner {
  private readonly publicAppUrl: string;

  public constructor(private readonly database: OutboxSqlExecutor, publicAppUrl: string) {
    const parsed = new URL(publicAppUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("PUBLIC_APP_URL должен использовать http или https");
    this.publicAppUrl = parsed.toString().replace(/\/$/u, "");
  }

  public async plan(event: BusinessEvent): Promise<readonly ChannelDeliveryCommand[]> {
    const result = await this.database.executeSql(
      `SELECT recipient_user_id::text, recipient_address, recipient_name,
              subject_template, body_template, allowed_variables,
              task_id::text, variables
         FROM public.load_max_event_plan($1::uuid)`,
      [String(event.id)]
    );
    const reservationId = reservationIdFromEvent(event);
    const commands: ChannelDeliveryCommand[] = [];
    for (const row of result.rows) {
      const userId = requiredText(row, "recipient_address").trim();
      // Неверный номер одного сотрудника не должен остановить остальные доставки события.
      if (!isValidMaxUserId(userId)) continue;
      const recipientUserId = requiredText(row, "recipient_user_id");
      const taskId = requiredText(row, "task_id");
      const variables = row.variables;
      if (!variables || typeof variables !== "object" || Array.isArray(variables)) {
        throw new Error("PostgreSQL вернул некорректные переменные шаблона MAX");
      }
      if (!Array.isArray(row.allowed_variables)) throw new Error("PostgreSQL вернул некорректный список переменных шаблона MAX");
      const rendered = renderNotificationTemplate({
        subjectTemplate: typeof row.subject_template === "string" ? row.subject_template : "",
        bodyTemplate: requiredText(row, "body_template"),
        allowedVariables: row.allowed_variables as readonly string[]
      }, { ...(variables as Record<string, unknown>), taskUrl: `${this.publicAppUrl}/tasks/${encodeURIComponent(taskId)}` });
      commands.push({
        idempotencyKey: channelDeliveryIdempotencyKey(event, "max", recipientUserId),
        eventCode: event.eventCode,
        recipientUserId,
        channel: "max",
        recipientAddress: userId,
        subject: rendered.subject,
        body: rendered.body,
        taskId,
        ...(reservationId ? { reservationId } : {})
      });
    }
    return commands;
  }
}

/** Чаще MAX спрашивать не нужно: номер нужен один раз, при подключении сотрудника. */
export const MAX_UPDATES_INTERVAL_MS = 10_000;

/**
 * Помощник подключения: сотрудник нажимает у бота «Начать» (или пишет /start), бот отвечает
 * его номером, сотрудник вписывает номер в «Мой профиль». Данных из базы бот не выдаёт.
 *
 * Обновления забираются запросом GET /updates. MAX советует его для проверки, а для работы —
 * Webhook: ему нужен адрес службы в интернете. На отправку уведомлений это не влияет.
 */
export class MaxUserIdResponder {
  private marker: number | undefined;
  private nextPollAt = 0;

  public constructor(private readonly client: MaxClient) {}

  public async poll(now: number = Date.now()): Promise<number> {
    if (now < this.nextPollAt) return 0;
    this.nextPollAt = now + MAX_UPDATES_INTERVAL_MS;
    const { status, body } = await this.client.updates(this.marker);
    const parsed = body as { readonly updates?: unknown; readonly marker?: unknown } | undefined;
    if (status !== 200 || !Array.isArray(parsed?.updates)) return 0;
    if (typeof parsed.marker === "number") this.marker = parsed.marker;
    let replied = 0;
    // Нажали «Начать» и сразу написали /start: одному человеку отвечаем один раз.
    for (const userId of new Set(parsed.updates.map(requestedBy).filter((id): id is string => Boolean(id)))) {
      const response = await this.client.send(userId, {
        text: `Ваш номер в MAX: <b>${userId}</b>\n\nВставьте его в CRM: нажмите на своё имя внизу меню, откроется «Мой профиль». Тогда уведомления CRM будут приходить сюда.`,
        format: "html",
        attachments: [{ type: "inline_keyboard", payload: { buttons: [[{ type: "clipboard", text: "Скопировать номер", payload: userId }]] } }]
      });
      if (messageId(response)) replied += 1;
    }
    return replied;
  }
}

/** Кто просит номер: нажал «Начать» или написал боту /start в личном диалоге. */
function requestedBy(update: unknown): string | undefined {
  const item = update as {
    readonly update_type?: unknown;
    readonly user?: { readonly user_id?: unknown; readonly is_bot?: unknown };
    readonly message?: {
      readonly sender?: { readonly user_id?: unknown; readonly is_bot?: unknown };
      readonly recipient?: { readonly chat_type?: unknown };
      readonly body?: { readonly text?: unknown };
    };
  } | undefined;
  const asId = (user: { readonly user_id?: unknown; readonly is_bot?: unknown } | undefined): string | undefined =>
    user && user.is_bot !== true && typeof user.user_id === "number" && Number.isSafeInteger(user.user_id) && user.user_id > 0
      ? String(user.user_id)
      : undefined;
  if (item?.update_type === "bot_started") return asId(item.user);
  if (item?.update_type !== "message_created" || item.message?.recipient?.chat_type !== "dialog") return undefined;
  const text = item.message.body?.text;
  return typeof text === "string" && /^\/(start|id)\b/u.test(text.trim()) ? asId(item.message.sender) : undefined;
}
