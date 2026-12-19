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
// Acepta una coma o un punto decimal, sin separadores de miles.
export function parseMoney(input, initial = false) {
  const value = String(input).trim();
  if (!/^-?(?:[0-9]+(?:[.,][0-9]{1,2})?|[.,][0-9]{1,2})$/.test(value)) return NaN;
  const amount = Number(value.replace(",", "."));
  if (initial) return Math.abs(amount) <= 1e12 ? amount : NaN;
  return amount > 0 && amount <= 999999999 ? amount : NaN;
}

export const cents = (value) => Math.round(value * 100);
export const sumCents = (sum, t) => sum + cents(t.amount);
export function totals(state, month) {
  const list = state.transactions.filter((t) => t.date.startsWith(month));
  const expenses = list.filter((t) => t.type === "expense");
  let opening = cents(roundMoney(state.initialBalance));
  let balance = opening;
  for (const t of state.transactions) {
    const delta = cents(t.amount) * (t.type === "income" ? 1 : -1);
    balance += delta;
    if (t.date.slice(0, 7) < month) opening += delta;
  }
  const income = list.filter((t) => t.type === "income").reduce(sumCents, 0);
  const spent = expenses.reduce(sumCents, 0);
  return {
    balance: balance / 100,
    opening: opening / 100,
    closing: (opening + income - spent) / 100,
    income: income / 100,
    spent: spent / 100,
    byCategory: categories.map((category) => ({
      category,
      amount: expenses.filter((t) => t.category === category).reduce(sumCents, 0) / 100,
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
    t.note.length <= 120 &&
    (t.item === undefined || (typeof t.item === "string" && !!t.item.trim() && t.item.length <= 120)) &&
    (t.quantity === undefined || (Number.isFinite(t.quantity) && t.quantity >= .001 && t.quantity <= 1e9))
  );
}

function validDate(date) {
  const d = new Date(date + "T12:00:00");
  return !Number.isNaN(d.getTime()) && localDate(d) === date;
}

// Vista previa en memoria. Nunca modifica ni guarda los movimientos.
export function previewProducts(state) {
  return state.transactions.map(t => {
    if (t.type !== "expense") return { ...t };
    const match = /^(\d+(?:[.,]\d+)?)\s+(?:(kg|g|l|ml|unidades?)\s+(?:de\s+)?)?([\p{L}][\p{L} -]*)$/iu.exec(t.note.trim());
    if (!match || !Number(match[1].replace(",", ".")) || /\b(y|más|con)\b/i.test(match[3]))
      return { ...t, suggestion: null };
    return { ...t, suggestion: {
      quantity: Number(match[1].replace(",", ".")),
      unit: match[2] || null,
      product: match[3]
    } };
  });
}

export function validPlan(plan) {
  if (plan === undefined) return true;
  return !!plan &&
    [undefined,"auto","iris","ocean","pine","rose","clay","grape"].includes(plan.accent) &&
    [undefined,"modern","classic","system"].includes(plan.font) &&
    [undefined,"plain","mist","dots","waves"].includes(plan.backdrop) && ["night","light"].includes(plan.theme) &&
    typeof plan.until === "string" && (!plan.until ||
      (/^\d{4}-\d{2}-\d{2}$/.test(plan.until) && validDate(plan.until))) &&
    Array.isArray(plan.reserves) && plan.reserves.length <= 100 &&
    plan.reserves.every(r => r && typeof r.name === "string" && r.name.trim() &&
      r.name.length <= 60 && typeof r.amount === "number" && parseMoney(r.amount) === r.amount) &&
    !!plan.budgets && typeof plan.budgets === "object" && !Array.isArray(plan.budgets) &&
    Object.entries(plan.budgets).every(([k,v]) => categories.includes(k) &&
      typeof v === "number" && parseMoney(v) === v);
}

export function suggestion(state, date = today()) {
  const { reserves = [], until } = state.plan ?? {};
  const reserved = reserves.reduce(sumCents, 0);
  const available = cents(roundMoney(state.initialBalance)) - reserved +
    state.transactions.reduce((n,t) => t.date > date ? n :
      n + (t.type === "income" ? 1 : -1) * cents(t.amount), 0);
  const [year, month] = date.split("-").map(Number);
  const end = until && until >= date ? until : localDate(new Date(year, month, 0));
  const days = (Date.parse(end) - Date.parse(date)) / 86400000 + 1;
  const step = ["CLP","COP"].includes(state.currency) ? 100 : 1;
  // El gasto de hoy no debe reducir retroactivamente la referencia diaria.
  const spent = state.transactions.filter(t => t.date === date && t.type === "expense").reduce(sumCents, 0);
  const daily = Math.floor(Math.max(0, available + spent) / (days * step)) * step;
  return { reserved: reserved/100, free: available/100, days, end,
    daily: daily/100, spent: spent/100, remaining: (daily-spent)/100 };

}

export function comparisons(state, month, date = today()) {
  const [y,m] = month.split("-").map(Number);
  const current = month === date.slice(0,7);
  const previous = localDate(new Date(y,m-2,1)).slice(0,7);
  const day = current ? Number(date.slice(-2)) : new Date(y,m,0).getDate();
  const priorDay = current ? Math.min(day,new Date(y,m-1,0).getDate()) : new Date(y,m-1,0).getDate();
  const sums = (period, last) => totals({...state,transactions:state.transactions.filter(
    t => Number(t.date.slice(-2)) <= last)},period).byCategory;
  const before = sums(previous,priorDay);
  return sums(month,day).map(({category,amount},i) => {
    const prior = before[i].amount;
    const budget = state.plan?.budgets[category];
    return {category,amount,prior,budget,day,priorDay,
      change: prior ? (cents(amount)-cents(prior))*100/cents(prior) : null,
      fast: current && budget && cents(amount)*new Date(y,m,0).getDate() > cents(budget)*day};
  });
}
