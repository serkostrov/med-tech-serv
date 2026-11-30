import { useEffect, useRef, useState, type FormEvent } from "react";
import { m2Api } from "./m2-api.js";
import { NotificationChannelsField } from "./NotificationChannels.js";
import { changedPreferences, preferenceMatrix, type NotificationPreferenceMatrix } from "./notification-channels.js";
import { Button, DialogForm, toast } from "./ui.js";

type ProfileState =
  | { readonly kind: "loading" }
  | { readonly kind: "failed"; readonly message: string }
  | { readonly kind: "loaded"; readonly email?: string; readonly maxUserId?: string; readonly role?: string };

/** Галочки каналов: что загрузили и что сейчас в форме. Не загрузились — блока нет, профиль работает. */
type ChannelsState = { readonly initial: NotificationPreferenceMatrix; readonly current: NotificationPreferenceMatrix } | null;

/**
 * «Мой профиль»: сотрудник сам вписывает свой номер MAX, который бот присылает после «Начать»,
 * и выбирает, какие уведомления получать на почту и в MAX (ТЗ, блок 5; созвон 28.11).
 * Роль и почту меняет администратор, здесь они только для справки.
 */
export function ProfileDialog({
  open,
  onOpenChange,
  fullName,
  roleName
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly fullName: string;
  readonly roleName: string;
}) {
  const [profile, setProfile] = useState<ProfileState>({ kind: "loading" });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [channels, setChannels] = useState<ChannelsState>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setProfile({ kind: "loading" });
    setChannels(null);
    setError(null);
    m2Api.myProfile()
      .then((loaded) => { if (!cancelled) setProfile({ kind: "loaded", ...loaded }); })
      .catch((loadError: unknown) => {
        if (!cancelled) setProfile({ kind: "failed", message: loadError instanceof Error ? loadError.message : "Не получилось загрузить профиль" });
      });
    m2Api.notificationPreferences()
      .then((rows) => { if (!cancelled) { const matrix = preferenceMatrix(rows); setChannels({ initial: matrix, current: matrix }); } })
      .catch(() => { if (!cancelled) setChannels(null); });
    return () => { cancelled = true; };
  }, [open, attempt]);

  // Пока профиль грузится, поле заблокировано и фокус уходит на «Отмена»: после загрузки ставим его в поле.
  useEffect(() => {
    if (profile.kind === "loaded") inputRef.current?.focus();
  }, [profile.kind]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Пока номер не загрузился, пустое поле не значит «убрать»: не сохраняем, чтобы не стереть номер.
    if (profile.kind !== "loaded") return;
    const value = String(new FormData(event.currentTarget).get("maxUserId") ?? "");
    // Номер не меняли — его не трогаем, чтобы не затереть номер, который за это время вписал администратор.
    const numberChanged = value.replace(/\s+/gu, "") !== (profile.maxUserId ?? "");
    const changedChannels = channels ? changedPreferences(channels.initial, channels.current) : [];
    if (!numberChanged && changedChannels.length === 0) { onOpenChange(false); return; }
    setSaving(true);
    setError(null);
    try {
      if (changedChannels.length > 0) await m2Api.saveNotificationPreferences(undefined, changedChannels);
      if (numberChanged) {
        const saved = await m2Api.setMyMaxUserId(value);
        toast.success(saved ? "Уведомления CRM будут приходить вам в MAX" : "Уведомления в MAX отключены", { title: saved ? "Номер MAX сохранён" : "Номер MAX убран" });
      } else {
        toast.success("Уведомления будут приходить так, как отмечено", { title: "Настройки уведомлений сохранены" });
      }
      onOpenChange(false);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Не получилось сохранить профиль");
    } finally {
      setSaving(false);
    }
  };

  const loaded = profile.kind === "loaded" ? profile : undefined;
  return (
    <DialogForm
      busy={saving}
      description="Номер MAX и какие уведомления получать на почту и в MAX."
      error={profile.kind === "failed" ? profile.message : error}
      onOpenChange={onOpenChange}
      onSubmit={submit}
      open={open}
      submitDisabled={profile.kind !== "loaded"}
      submitLabel="Сохранить"
      title="Мой профиль"
    >
      <dl className="profile-summary field-wide">
        <dt>Сотрудник</dt><dd>{fullName}</dd>
        <dt>Роль</dt><dd>{roleName}</dd>
        {loaded?.email ? <><dt>E-mail</dt><dd>{loaded.email}</dd></> : null}
      </dl>
      {profile.kind === "failed"
        ? <div className="field-wide profile-retry">
          <p className="profile-hint">Номер MAX не загрузился, поэтому сохранять пока нельзя: иначе сохранённый номер мог бы стереться.</p>
          <Button onClick={() => setAttempt((value) => value + 1)} variant="secondary">Повторить</Button>
        </div>
        : <label className="field-wide">Номер MAX
          <input
            autoComplete="off"
            defaultValue={loaded?.maxUserId ?? ""}
            disabled={!loaded}
            inputMode="numeric"
            key={loaded ? "loaded" : "loading"}
            name="maxUserId"
            placeholder={loaded ? "Например, 123456789" : "Загружаем…"}
            ref={inputRef}
          />
        </label>}
      {profile.kind === "failed" ? null : <p className="field-wide profile-hint">
        Откройте бота компании в MAX и нажмите «Начать»: он пришлёт номер. Вставьте его сюда и сохраните.
        Чтобы уведомления в MAX не приходили, очистите поле.
      </p>}
      {loaded && channels ? <NotificationChannelsField
        matrix={channels.current}
        onChange={(current) => setChannels((state) => (state ? { ...state, current } : state))}
        role={loaded.role}
        maxLinked={Boolean(loaded.maxUserId)}
      /> : null}
    </DialogForm>
  );
}
