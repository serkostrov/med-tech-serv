/**
 * Площадка и плательщик новой задачи (созвон с заказчиком 28.11.2026, 46:56–51:31).
 *
 * Выбор клиента меняет только задачу: прибор остаётся на своей площадке. Перенести прибор
 * можно только отметкой «Прибор переехал», и делается это при создании задачи, а не в момент
 * выбора. Прибору без площадки или плательщика они записываются при создании: переносить
 * там нечего, а без них задачу не создать.
 */
export interface TaskClientDevice {
  readonly siteId?: string | undefined;
  readonly payerId?: string | undefined;
}

export interface TaskClientChoice {
  readonly siteId: string;
  readonly siteName: string;
  /** Плательщик выбранного человека или площадки, если он есть в справочнике. */
  readonly payerId?: string | undefined;
}

export interface TaskClientPlan {
  readonly siteId?: string;
  readonly payerId?: string;
  /** Площадка и плательщик, которые нужно записать в прибор при создании задачи. */
  readonly deviceSiteId?: string;
  readonly devicePayerId?: string;
  /** Клиент с другой площадки, чем у прибора: показываем отметку «Прибор переехал». */
  readonly otherSite: boolean;
  /** Плательщика выбрали руками, и он не тот, что подставился: нужна причина. */
  readonly needsReason: boolean;
  /** Причина, которую форма ставит сама: плательщик сменился вместе с клиентом. */
  readonly autoReason?: string;
}

export function taskClientPlan(input: {
  readonly device: TaskClientDevice;
  readonly client?: TaskClientChoice | undefined;
  /** Плательщик, выбранный руками; пусто — подставленный. */
  readonly payerId?: string | undefined;
  readonly deviceMoved: boolean;
}): TaskClientPlan {
  const { device, client, deviceMoved } = input;
  const otherSite = Boolean(client && device.siteId && client.siteId !== device.siteId);
  const siteId = client?.siteId ?? device.siteId;
  // На своей площадке плательщик — из прибора; с другой площадкой — её плательщик.
  const suggested = otherSite ? client?.payerId ?? device.payerId : device.payerId ?? client?.payerId;
  const payerId = input.payerId || suggested;
  const moving = otherSite && deviceMoved;
  const deviceSiteId = moving || !device.siteId ? siteId : undefined;
  const devicePayerId = moving || !device.payerId ? (moving ? suggested : payerId) : undefined;
  const devicePayerAfter = devicePayerId ?? device.payerId;
  const overridden = Boolean(payerId && devicePayerAfter && payerId !== devicePayerAfter);
  const manual = Boolean(input.payerId && input.payerId !== suggested);
  return {
    ...(siteId ? { siteId } : {}),
    ...(payerId ? { payerId } : {}),
    ...(deviceSiteId && deviceSiteId !== device.siteId ? { deviceSiteId } : {}),
    ...(devicePayerId && devicePayerId !== device.payerId ? { devicePayerId } : {}),
    otherSite,
    needsReason: overridden && manual,
    ...(overridden && !manual && client ? { autoReason: `Клиент задачи: ${client.siteName}` } : {})
  };
}

/** Плательщики выбранных задач: у каждой свой снимок, у старых задач без него — плательщик прибора (0078). */
export function taskPayerIds(
  tasks: readonly { readonly payerId?: string | undefined; readonly equipmentId?: string | undefined }[],
  equipment: readonly { readonly id: string; readonly payerId?: string | undefined }[]
): readonly string[] {
  const ids = tasks
    .map((task) => task.payerId || equipment.find((item) => item.id === task.equipmentId)?.payerId)
    .filter((value): value is string => Boolean(value));
  return [...new Set(ids)];
}
