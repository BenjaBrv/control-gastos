import test from "node:test";
import assert from "node:assert/strict";
import {
  totals,
  weekRange,
  weeklyRows,
  validTransaction,
} from "../src/model.js";
const transaction = (date, type, amount, category = "Alimentación") => ({
  id: date + type,
  date,
  type,
  amount,
  category,
  note: "",
});
test("saldo global e informes mensuales independientes", () => {
  const state = {
    initialBalance: 100,
    transactions: [
      transaction("2026-09-30", "income", 200),
      transaction("2026-10-01", "expense", 30),
      transaction("2026-10-02", "expense", 20, "Transporte"),
      transaction("2026-11-01", "income", 40),
    ],
  };
  const t = totals(state, "2026-10");
  assert.equal(t.balance, 290);
  assert.equal(t.spent, 50);
  assert.equal(t.income, 0);
  assert.equal(t.byCategory[0].amount, 30);
});
test("semana de lunes a domingo cruza mes y año sin perder movimientos", () => {
  assert.deepEqual(weekRange("2026-01-01"), {
    start: "2025-12-29",
    end: "2026-01-04",
  });
  const state = {
    transactions: [
      transaction("2025-12-28", "expense", 1),
      transaction("2025-12-29", "expense", 2),
      transaction("2026-01-04", "income", 3),
      transaction("2026-01-05", "expense", 4),
    ],
  };
  assert.equal(weeklyRows(state, "2026-01-01").length, 2);
});
test("rechaza importes inválidos y categorías desconocidas", () => {
  assert.equal(
    validTransaction(transaction("2026-10-12", "expense", -1)),
    false,
  );
  assert.equal(
    validTransaction(transaction("2026-10-12", "expense", NaN)),
    false,
  );
  assert.equal(
    validTransaction(transaction("2026-10-12", "expense", 10, "Desconocida")),
    false,
  );
});

test('rechaza fechas imposibles y datos corruptos', () => {
  assert.equal(validTransaction(null), false);
  assert.equal(validTransaction(transaction('2026-02-30', 'expense', 10)), false);
  assert.equal(validTransaction(transaction('2026-10-12', 'expense', 1.001)), false);
});
