export const categories = [
  "Alimentación",
  "Transporte",
  "Compras",
  "Hogar",
  "Salud",
  "Ocio",
  "Otros",
];
export const colors = [
  "#8b7cf6",
  "#f4b860",
  "#64bba4",
  "#779fe0",
  "#ed8ca7",
  "#b99bcd",
  "#9aa3b3",
];
export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function weekRange(date) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const start = localDate(d);
  d.setDate(d.getDate() + 6);
  return { start, end: localDate(d) };
}
function localDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export const roundMoney = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export function totals(state, month) {
  const list = state.transactions.filter((t) => t.date.startsWith(month));
  const expenses = list.filter((t) => t.type === "expense");
  return {
    balance: roundMoney(
      state.initialBalance +
        state.transactions.reduce(
          (s, t) => s + (t.type === "income" ? t.amount : -t.amount),
          0,
        ),
    ),
    income: list
      .filter((t) => t.type === "income")
      .reduce((s, t) => s + t.amount, 0),
    spent: expenses.reduce((s, t) => s + t.amount, 0),
    byCategory: categories.map((category) => ({
      category,
      amount: expenses
        .filter((t) => t.category === category)
        .reduce((s, t) => s + t.amount, 0),
    })),
    list,
  };
}
export function weeklyRows(state, date) {
  const { start, end } = weekRange(date);
  return state.transactions
    .filter((t) => t.date >= start && t.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date));
}
export function validTransaction(t) {
  return (
    !!t && typeof t === "object" &&
    ["expense", "income"].includes(t.type) &&
    Number.isFinite(t.amount) &&
    t.amount > 0 &&
    roundMoney(t.amount) === t.amount &&
    /^\d{4}-\d{2}-\d{2}$/.test(t.date) &&
    validDate(t.date) &&
    categories.includes(t.category) &&
    typeof t.note === "string" &&
    t.note.length <= 120
  );
}

function validDate(date) {
  const d = new Date(date + "T12:00:00");
  return !Number.isNaN(d.getTime()) && localDate(d) === date;
}
