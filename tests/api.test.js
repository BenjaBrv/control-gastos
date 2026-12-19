import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createApp } from "../server/app.js";
test("cuentas, aislamiento, sincronización, conflictos y cierre de sesión", async () => {
  const dataDir = mkdtempSync(path.join(tmpdir(), "bolsillo-test-"));
  const { app, db } = createApp({ dataDir, secure: false });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const request = (url, method = "GET", body, cookie) =>
    fetch(base + url, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(cookie ? { Cookie: cookie } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  try {
    assert.equal((await request("/api/state")).status, 401);
    const signup = await request("/api/register", "POST", {
      email: "test@example.com",
      password: "test-password-123",
    });
    assert.equal(signup.status, 201);
    const cookie = signup.headers.get("set-cookie").split(";")[0];
    assert.match(signup.headers.get("set-cookie"), /HttpOnly/);
    const initial = await (
      await request("/api/state", "GET", null, cookie)
    ).json();
    assert.equal(initial.state.currency, "EUR");
    assert.equal(initial.revision, 0);
    const state = {
      currency: "EUR",
      initialBalance: 500,
      plan: {theme:"night",until:"2027-01-01",reserves:[{name:"Viaje",amount:10.25}],budgets:{Ocio:30}},
      transactions: [
        {
          id: "one",
          type: "expense",
          date: "2026-10-12",
          category: "Alimentación",
          note: "Compra",
          amount: 25.5,
        },
      ],
    };
    assert.equal(
      (await request("/api/state", "PUT", { state, revision: 0 }, cookie))
        .status,
      200,
    );
    assert.equal(
      (await request("/api/state", "PUT", { state, revision: 0 }, cookie))
        .status,
      409,
    );
    const login = await request("/api/login", "POST", {
      email: "test@example.com",
      password: "test-password-123",
    });
    assert.equal(login.status, 200);
    const otherDevice = login.headers.get("set-cookie").split(";")[0];
    const synced = await (
      await request("/api/state", "GET", null, otherDevice)
    ).json();
    assert.deepEqual(synced.state, state);
    const otherUser = await request("/api/register", "POST", {
      email: "other@example.com",
      password: "other-password-123",
    });
    const otherCookie = otherUser.headers.get("set-cookie").split(";")[0];
    assert.equal(
      (await (await request("/api/state", "GET", null, otherCookie)).json())
        .state.transactions.length,
      0,
    );
    assert.equal(
      (
        await request("/api/login", "POST", {
          email: "test@example.com",
          password: "incorrect-pass",
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await request(
          "/api/state",
          "PUT",
          {
            state: {
              ...state,
              transactions: [{ ...state.transactions[0], amount: -10 }],
            },
            revision: 1,
          },
          cookie,
        )
      ).status,
      400,
    );
    const crossOrigin = await fetch(base + "/api/state", {
      method: "PUT",
      headers: {
        Cookie: cookie,
        "Content-Type": "application/json",
        Origin: "https://evil.example",
      },
      body: JSON.stringify({ state, revision: 1 }),
    });
    assert.equal(crossOrigin.status, 403);
    assert.equal(
      (await request("/api/logout", "POST", {}, cookie)).status,
      200,
    );
    assert.equal(
      (await request("/api/state", "GET", null, cookie)).status,
      401,
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
    rmSync(dataDir, { recursive: true, force: true });
  }
});
