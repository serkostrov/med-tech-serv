import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { M2ApiClient } from "./m2-api.js";

/** Поддельный клиент Supabase только с вызовом функций базы. */
function rpcClient(response: { data?: unknown; error?: { message: string; code?: string } | null }) {
  const calls: { fn: string; args: unknown }[] = [];
  const client = {
    rpc: (fn: string, args: unknown) => {
      calls.push({ fn, args });
      return Promise.resolve({ data: null, error: null, ...response });
    }
  };
  return { client: client as never, calls };
}

describe("свой номер MAX в профиле (0082)", () => {
  it("сохраняет номер без пробелов через функцию базы", async () => {
    const { client, calls } = rpcClient({ data: "77000111" });
    assert.equal(await new M2ApiClient(client).setMyMaxUserId(" 77 000 111 "), "77000111");
    assert.deepEqual(calls, [{ fn: "set_my_max_user_id", args: { p_user_id: "77000111" } }]);
  });

  it("пустое поле отключает MAX", async () => {
    const { client, calls } = rpcClient({ data: null });
    assert.equal(await new M2ApiClient(client).setMyMaxUserId("  "), undefined);
    assert.deepEqual(calls[0]?.args, { p_user_id: "" });
  });

  it("буквы и минус в базу не отправляет", async () => {
    const { client, calls } = rpcClient({ data: null });
    await assert.rejects(new M2ApiClient(client).setMyMaxUserId("abc"), /только из цифр/u);
    await assert.rejects(new M2ApiClient(client).setMyMaxUserId("-100123"), /только из цифр/u);
    assert.equal(calls.length, 0);
  });

  it("пока базу не обновили, объясняет, что номер вписывает администратор", async () => {
    const { client } = rpcClient({ error: { message: "Could not find the function public.set_my_max_user_id(p_user_id)", code: "PGRST202" } });
    await assert.rejects(new M2ApiClient(client).setMyMaxUserId("123"), /администратор/u);
  });
});
