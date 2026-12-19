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

import { parseMoney } from "../src/model.js";

test("coma, punto, límites y saldo negativo", () => {
  for (const value of ["3,49", "3.49"]) {
    assert.equal(parseMoney(value), 3.49);
    assert.ok(validTransaction(transaction("2026-12-19", "expense", parseMoney(value))));
  }
  assert.equal(parseMoney(",05"), 0.05);
  assert.equal(parseMoney("-2,75", true), -2.75);
  for (const value of ["", "0", "-1", "3,499", "1.200,50", "1e2", "1000000000"])
    assert.ok(Number.isNaN(parseMoney(value)));
});

test("apertura y cierre excluyen los meses posteriores", () => {
  const state = { initialBalance: 400, transactions: [
    transaction("2026-11-30", "expense", 15),
    transaction("2026-12-01", "income", 10),
    transaction("2026-12-19", "expense", 255),
    transaction("2027-01-01", "expense", 3.49),
  ] };
  const t = totals(state, "2026-12");
  assert.deepEqual([t.opening, t.closing, t.balance], [385, 140, 136.51]);
  assert.equal(totals(state, "2027-01").opening, 140);
  assert.equal(totals(state, "2027-02").closing, 136.51);
});

test("suma céntimos sin residuos en categorías", () => {
  const t = totals({ initialBalance: 0.3, transactions: [0.1, 0.2].map(
    amount => transaction("2026-12-01", "expense", amount)
  ) }, "2026-12");
  assert.deepEqual([t.spent, t.byCategory[0].amount, t.closing], [0.3, 0.3, 0]);
});

import { previewProducts } from "../src/model.js";
test("la vista previa conserva el historial sin duplicar gastos", () => {
  const state = { initialBalance: 100, transactions:
    ["12 huevos", "1,5 kg de harina", "7 Up 2L", "Chocolates"].map((note, i) =>
      ({ ...transaction("2026-12-19", "expense", 3.49), note, id: String(i) })) };
  const original = structuredClone(state);
  const transactions = previewProducts(state);
  assert.deepEqual(state, original);
  assert.deepEqual(transactions.map(({suggestion, ...t}) => t), original.transactions);
  assert.deepEqual(transactions.map(t => t.suggestion), [
    {quantity: 12, unit: null, product: "huevos"},
    {quantity: 1.5, unit: "kg", product: "harina"}, null, null]);
  assert.equal(totals({...state, transactions}, "2026-12").balance, 86.04);
});

import {suggestion, comparisons, validPlan} from "../src/model.js";
test("la reserva queda fuera del gasto y los 30 días incluyen ambos extremos",()=>{
  const plan={theme:"night",until:"2027-04-28",reserves:[{name:"Viaje",amount:20}],budgets:{}};
  const state={initialBalance:50,transactions:[],plan};
  assert.ok(validPlan(plan));
  assert.equal(suggestion(state,"2027-03-30").daily,1);
  assert.equal(totals(state,"2027-03").spent,0);
  assert.equal(validPlan({...plan,until:"2027-02-29"}),false);
});
test("la referencia no cambia al sumar gastos de hoy",()=>{
  const date="2027-03-30", state={initialBalance:20,transactions:[]};
  for(const [amount,left] of [[4,6],[6,0],[2.5,-2.5],[10,-12.5]]){
    state.transactions.push(transaction(date,"expense",amount));
    assert.equal(suggestion(state,date).daily,10);
    assert.equal(suggestion(state,date).remaining,left);
  }
  assert.equal(suggestion(state,"2027-03-31").daily,0);
});
test("enero se compara con el mismo tramo de diciembre",()=>{
  const state={initialBalance:0,transactions:["2026-12-01","2026-12-26","2027-01-03"].map((d,i)=>transaction(d,"expense",i+1))};
  assert.equal(comparisons(state,"2027-01","2027-01-10")[0].change,200);
});
