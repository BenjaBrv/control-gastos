import "@fontsource-variable/manrope/index.css";
import "./style.css";
import {scanner, mountScanner} from "./scanner.js";
import {applyLook,appearance,help,tour} from "./preferences.js";
let categoryFilter = "", stopCamera;

import {
  categories,
  colors,
  today,
  weekRange,
  totals,
  weeklyRows,
  validTransaction,
  parseMoney, cents, sumCents, validPlan, suggestion, comparisons,
} from "./model.js";
let state = { currency: "EUR", initialBalance: 0, transactions: [] };
let revision = 0,
  email = "",
  saving = false;
let month = today().slice(0, 7),
  tab = "overview",
  filter = "all";
function icon(name, size = 20) {
  const paths = {
    wallet: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 8h18M16 12h5v5h-5a2.5 2.5 0 0 1 0-5Z"/>',
    overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    transactions: '<path d="M4 8h16m-5-5 5 5-5 5M20 16H4m5-5-5 5 5 5"/>',
    reports: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 16v-4m5 4V7m5 9v-6"/>',
    settings: '<path d="m9 3-1 3-3 1 1 3-2 2 2 2-1 3 3 1 1 3h6l1-3 3-1-1-3 2-2-2-2 1-3-3-1-1-3Z"/><circle cx="12" cy="12" r="3"/>',
    up: '<path d="M6 18 18 6M7 6h11v11"/>',
    down: '<path d="M18 6 6 18M6 7v11h11"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5M6 6a8 8 0 0 1 13 3M18 18A8 8 0 0 1 5 15"/>',
    food: '<path d="M5 3v7m3-7v7M3 3v5a4 4 0 0 0 8 0V3M7 12v9m11-18v18m0-18c-4 1-4 9 0 9"/>',
    transport: '<rect x="5" y="3" width="14" height="15" rx="3"/><path d="M5 9h14m-11 9-2 3m10-3 2 3"/><circle cx="8" cy="14" r="1"/><circle cx="16" cy="14" r="1"/>',
    shopping: '<path d="m4 8-1 13h18L20 8Z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',
    home: '<path d="m3 10 9-7 9 7M5 9v12h14V9m-10 12v-7h6v7"/>',
    health: '<path d="M12 21S2 15 2 8a5 5 0 0 1 10-1 5 5 0 0 1 10 1c0 7-10 13-10 13Z"/>',
    leisure: '<path d="m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z"/>',
    other: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.other}</svg>`;
}
const icons = Object.fromEntries(['wallet','overview','transactions','reports','settings'].map(name => [name, icon(name)]));
const money = (n) =>
  new Intl.NumberFormat("es", {
    style: "currency",
    currency: state.currency,
    maximumFractionDigits: ["CLP", "COP"].includes(state.currency) && Number.isInteger(n) ? 0 : 2,
  }).format(n);
const escape = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const dateLabel = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("es", {
    day: "numeric",
    month: "short",
  });
async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
  });
  const data = await response.json();
  if (!response.ok) {
    const err = new Error(data.error || "No se pudo completar la operación");
    err.status = response.status;
    throw err;
  }
  return data;
}
async function save(next) {
  if (saving) {
    toast("Espera a que termine el guardado.");
    return false;
  }
  saving = true;
  try {
    const result = await api("/api/state", {
      method: "PUT",
      body: JSON.stringify({ state: next, revision }),
    });
    state = next;
    revision = result.revision;
    return true;
  } catch (e) {
    if (e.status === 401) authView();
    else
      toast(
        e.status === 409
          ? "Hay cambios en otro dispositivo. Pulsa Actualizar y vuelve a intentarlo."
          : e.message || "Sin conexión: el movimiento no se ha guardado.",
      );
    return false;
  } finally {
    saving = false;
  }
}
async function refresh() {
  try {
    const data = await api("/api/state");
    state = data.state;
    revision = data.revision;
    email = data.email;
    render();
  } catch (e) {
    if (e.status === 401) authView();
    else authView("No se pudo conectar con el servidor. Inténtalo de nuevo.");
  }
}
function authView(error = "") {
  stopCamera?.();applyLook();tab="overview";filter="all";categoryFilter="";
  document.querySelector("#app").innerHTML =
    `<div class="auth-shell"><div class="auth-card"><div class="brand"><span class="brand-icon">${icon("wallet")}</span> Mi bolsillo</div><span class="eyebrow">TU DINERO, BAJO CONTROL</span><h1>Un bolsillo más tranquilo.</h1><p>Tu saldo, tus gastos y tus metas. Todo en un lugar, desde cualquier dispositivo.</p><form id="auth-form"><label>Correo electrónico<input type="email" name="email" autocomplete="email" required maxlength="254"></label><label>Contraseña<input type="password" name="password" autocomplete="current-password" required minlength="10" maxlength="128"></label><p class="auth-error" role="alert">${escape(error)}</p><button class="primary wide" id="auth-submit">Iniciar sesión</button></form><button class="auth-switch" id="auth-switch">¿Primera vez? Crea tu cuenta</button><p class="privacy-note">Tus datos se guardan en tu cuenta. Usa una contraseña única; esta versión no incluye recuperación por correo.</p></div></div>`;
  let register = false;
  document.querySelector("#auth-switch").onclick = () => {
    register = !register;
    document.querySelector("#auth-submit").textContent = register
      ? "Crear cuenta"
      : "Iniciar sesión";
    document.querySelector("#auth-switch").textContent = register
      ? "Ya tengo cuenta"
      : "¿Primera vez? Crea tu cuenta";
    document.querySelector("[name=password]").autocomplete = register
      ? "new-password"
      : "current-password";
  };
  document.querySelector("#auth-form").onsubmit = async (e) => {
    e.preventDefault();
    const button = document.querySelector("#auth-submit");
    button.disabled = true;
    const fields = new FormData(e.target);
    try {
      await api(register ? "/api/register" : "/api/login", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(fields)),
      });
      await refresh();
      if(register && document.querySelector("#dialog")) tour(openDialog);
    } catch (err) {
      document.querySelector(".auth-error").textContent =
        err.message || "No se pudo conectar con el servidor.";
      button.disabled = false;
    }
  };
}
function toast(text) {
  let el = document.querySelector("#toast");
  el.textContent = text;
  el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 4000);
}
icons.scan = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 3h14v18l-4-2-3 2-3-2-4 2zM8 8h8M8 12h8"/></svg>';
icons.help = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2l-2 2v1m0 2v1"/></svg>';
function nav() {
  return ["overview", "transactions", "scan", "reports", "settings","help"]
    .map(
      (id, i) =>
        `<button class="nav-item ${tab === id ? "active" : ""}" data-tab="${id}"><span>${icons[id]}</span><b>${["Resumen", "Movimientos","Boletas", "Reportes", "Ajustes","Ayuda"][i]}</b></button>`,
    )
    .join("");
}
function render() {
  stopCamera?.();
  applyLook(state.plan);
  const night = state.plan?.theme === "night";
  document.documentElement.dataset.theme = night ? "night" : "light";
  document.querySelector('meta[name="theme-color"]').content = night ? "#070a10" : "#f7f8fa";
  colors[0] = night ? "#499cff" : "#8b7cf6";
  const t = totals(state, month);
  document.querySelector("#app").innerHTML =
    `<aside><a class="brand" href="#"><span class="brand-icon">${icons.wallet}</span> Mi bolsillo<span class="brand-dot">●</span></a><div class="nav-caption">TU ESPACIO PERSONAL</div><nav>${nav()}</nav><div class="sidebar-bottom"><span class="privacy-icon">✓</span><b>Tu dinero, bajo control</b><p>Un pequeño hábito.<br>Una gran tranquilidad.</p></div></aside><main><header><div class="mobile-brand">${icon("wallet")} Mi bolsillo</div><div class="breadcrumb">Mi espacio <span>/</span> ${{ overview: "Resumen", transactions: "Movimientos", reports: "Reportes", scan:"Boletas",help:"Ayuda",settings: "Ajustes" }[tab]}</div><div class="header-right"><span class="sync-label">● ${escape(email)}</span><button class="refresh" id="refresh" aria-label="Actualizar datos" title="Actualizar datos">${icon("refresh", 16)}</button><button class="signout" id="logout">Salir</button><span class="avatar">YO</span></div></header><section class="content"><div class="page-heading"><div><span class="eyebrow">TUS FINANZAS, EN UN VISTAZO</span><h1>${{ overview: "Cada gasto cuenta.", transactions: "Tus movimientos.", reports: "La semana en números.", scan:"Escanear boleta",help:"¿Cómo te ayudamos?",settings: "A tu manera." }[tab]}</h1><p>${{ overview: "Ten claro lo que tienes y descubre a dónde va tu dinero.", transactions: "Los pequeños detalles que construyen tu mes.", reports: "Revisa tus hábitos y lleva tus cuentas a Excel.", scan:"Fotografía tu compra y comprueba cada importe antes de guardar.",help:"Elige una pregunta para abrir la sección correspondiente.",settings: "Personaliza tu bolsillo y cuida tus datos." }[tab]}</p></div><button class="primary" id="add">＋ Nuevo movimiento</button></div>${tab==="scan"?scanner():tab==="help"?help():tab === "settings" ? settings() : tab === "reports" ? reports() : `<div class="period-row"><span>${tab === "overview" ? "Resumen del mes" : "Historial del mes"}</span><input aria-label="Mes seleccionado" type="month" id="month" value="${month}"></div>${tab === "overview" ? overview(t) : transactions(t.list)}`}<footer>Hecho para vivir con más tranquilidad. <span>Tu bolsillo, a tu ritmo.</span></footer></section></main><nav class="mobile-nav">${nav()}</nav><dialog id="dialog"></dialog><div id="toast" role="status"></div>`;
  if(tab==="scan") stopCamera=mountScanner(money,async rows=>{
    if(!await save({...state,transactions:[...state.transactions,...rows]}))return false;
    month=rows[0].date.slice(0,7);
    tab="transactions";filter="expense";categoryFilter="";
    render();toast("Compra guardada");return true;
  });
  document.querySelector("#tour")?.addEventListener("click",()=>tour(openDialog));
  document.querySelector("#category-filter")?.addEventListener("change",e=>{categoryFilter=e.target.value;render()});
  const form=document.querySelector("#settings-form");
  form?.addEventListener("change",()=>applyLook(Object.fromEntries(new FormData(form))));
  document.querySelectorAll("[data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        tab = b.dataset.tab;
        const target=b.dataset.target;
        render();
        if(target) document.querySelector(target)?.focus();
      }),
  );
  document.querySelector("#refresh").onclick = refresh;
  document.querySelector("#logout").onclick = async () => {
    try {
      await api("/api/logout", { method: "POST", body: "{}" });
      state = { currency: "EUR", initialBalance: 0, transactions: [] };
      authView();
    } catch (e) {
      toast("No se pudo cerrar la sesión. Inténtalo de nuevo.");
    }
  };
  document.querySelector("#add").onclick = () => movement();
  document.querySelector("#month")?.addEventListener("change", (e) => {
    if (e.target.value) {
      month = e.target.value;
      render();
    }
  });
  document
    .querySelectorAll("[data-delete]")
    .forEach((b) => (b.onclick = () => remove(b.dataset.delete)));
  document.querySelector("#filter")?.addEventListener("change", (e) => {
    filter = e.target.value;
    render();
  });
  document.querySelector("#export")?.addEventListener("click", exportExcel);
  document.querySelector("#week")?.addEventListener("change", updateReport);
  document
    .querySelector("#settings-form")
    ?.addEventListener("submit", saveSettings);
  document.querySelector("#new-reserve")?.addEventListener("click", () => {
    const rows = document.querySelector("#reserves");
    rows.insertAdjacentHTML("beforeend", reserveRow());
    rows.lastElementChild.querySelector("input").focus();
  });
  document.querySelector("#reserves")?.addEventListener("click", e => {
    if (e.target.matches("[data-release]")) e.target.closest(".reserve").remove();
  });
  document.querySelector("#backup")?.addEventListener("click", backup);
  document.querySelector("#restore")?.addEventListener("change", restore);
}
function overview(t) {
  const top = [...t.byCategory].sort((a, b) => b.amount - a.amount)[0];
  return `<div class="stats"><article class="balance"><div class="card-label">Saldo total <span>${icon("up", 18)}</span></div><strong>${money(t.balance)}</strong><p>Todo el historial</p><p>Saldo al inicio del mes: <b>${money(t.opening)}</b><br>Saldo del mes seleccionado: <b>${money(t.closing)}</b></p><div class="balance-line"></div></article><article class="stat-card"><div class="card-label"><span class="metric-icon green">${icon("down", 16)}</span> Ingresos del mes</div><strong>${money(t.income)}</strong><p>Todo lo que entra a tu bolsillo</p></article><article class="stat-card"><div class="card-label"><span class="metric-icon orange">${icon("up", 16)}</span> Gastos del mes</div><strong>${money(t.spent)}</strong><p>${t.spent ? "Un paso más hacia conocer tus hábitos" : "Empieza con tu primer movimiento"}</p></article></div>${planning()}<div class="charts-grid"><article class="panel"><div class="panel-heading"><div><h2>¿En qué se va tu dinero?</h2><p>Gastos por categoría</p></div><span class="subtle-pill">Este mes</span></div>${categoryChart(t)}<div class="insight"><span>✦</span> ${t.spent ? `<b>${escape(top.category)}</b> representa el ${Math.round((top.amount / t.spent) * 100)}% de tus gastos este mes.` : "Cuando registres gastos, aquí descubrirás tu categoría principal."}</div></article><article class="panel"><div class="panel-heading"><div><h2>Tu ritmo de gastos</h2><p>Cómo avanza tu mes</p></div><span class="chart-key">● Gastos</span></div>${bars(t.list, month)}<div class="chart-note">Cada semana es una oportunidad para empezar de nuevo.</div></article></div><article class="panel movements"><div class="panel-heading"><div><h2>Últimos movimientos</h2><p>Lo más reciente de este mes</p></div><button class="text-button" data-tab="transactions">Ver todos →</button></div>${list(
    t.list
      .slice()
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5),
  )}</article><div class="weekly-banner"><span class="banner-icon">${icon("reports", 25)}</span><div><b>Tu semana, lista para revisar</b><p>Exporta tus movimientos y gráficos en un reporte de Excel.</p></div><button class="secondary" data-tab="reports">Ver reporte →</button></div>`;
}
function categoryChart(t) {
  const nonzero = t.byCategory.filter((c) => c.amount);
  let pos = 0;
  const segments = t.byCategory
    .filter((c) => c.amount)
    .map((c) => {
      const end = pos + (c.amount / t.spent) * 100;
      const v = `${colors[categories.indexOf(c.category)]} ${pos}% ${end}%`;
      pos = end;
      return v;
    });
  return `<div class="category-chart"><div class="donut" style="background:${segments.length ? `conic-gradient(${segments.join(",")})` : "#eef0f4"}"><div><small>Total de gastos</small><b>${money(t.spent)}</b></div></div><div class="legend">${(nonzero.length ? nonzero : t.byCategory.slice(0, 4)).map((c) => `<div><span class="legend-dot" style="background:${colors[categories.indexOf(c.category)]}"></span><span>${c.category}</span><b>${money(c.amount)}</b></div>`).join("")}</div></div>`;
}
function bars(rows, selected) {
  const amounts = Array.from(
    {
      length: Math.ceil(
        new Date(
          Number(selected.slice(0, 4)),
          Number(selected.slice(5)),
          0,
        ).getDate() / 7,
      ),
    },
    (_, i) =>
      rows
        .filter(
          (t) =>
            t.type === "expense" &&
            Math.floor((Number(t.date.slice(-2)) - 1) / 7) === i,
        )
        .reduce(sumCents, 0) / 100,
  );
  const max = Math.max(...amounts, 1);
  return `<div class="bar-chart">${amounts.map((n, i) => `<div class="bar-column"><span>${money(n)}</span><div class="bar-track"><div class="bar-fill" style="height:${n ? Math.max(5, (n / max) * 100) : 0}%"></div></div><small>${i * 7 + 1}–${Math.min(i * 7 + 7, new Date(Number(selected.slice(0, 4)), Number(selected.slice(5)), 0).getDate())}</small></div>`).join("")}</div><div class="axis-label">Días del mes</div>`;
}
function list(rows) {
  return rows.length
    ? `<div class="transaction-list">${rows.map((t) => `<div class="transaction"><span class="transaction-icon" style="background:${t.type === "income" ? "#e9f6ef" : colors[categories.indexOf(t.category)] + "20"};color:${t.type === "income" ? "#32936b" : colors[categories.indexOf(t.category)]}">${icon(t.type === "income" ? "down" : ["food", "transport", "shopping", "home", "health", "leisure", "other"][categories.indexOf(t.category)], 18)}</span><div class="transaction-info"><b>${escape(t.item || t.note || (t.type === "income" ? "Ingreso" : t.category))}</b><span>${t.item&&t.note?escape(t.note)+" · ":""}${t.quantity?escape(t.quantity)+" × "+money(t.amount/t.quantity)+" aprox. · ":""}${t.category} <i>·</i> ${dateLabel(t.date)}</span></div><strong class="${t.type === "income" ? "positive" : ""}">${t.type === "income" ? "+" : "−"}${money(t.amount)}</strong><button class="delete" data-delete="${escape(t.id)}" aria-label="Eliminar ${escape(t.note || t.category)}">×</button></div>`).join("")}</div>`
    : `<div class="empty"><span>${icon("up", 24)}</span><b>Tu historia empieza aquí</b><p>Registra un ingreso o gasto para ver tus movimientos.</p></div>`;
}
function transactions(rows) {
  const matches=rows.filter(t=>(filter==="all"||t.type===filter)&&(!categoryFilter||t.category===categoryFilter));
  const subtotal=type=>money(matches.filter(t=>t.type===type).reduce(sumCents,0)/100);
  return `<article class="panel"><div class="panel-heading"><h2>Movimientos · ${matches.length}</h2><div class="controls"><select id="category-filter" aria-label="Filtrar por categoría"><option value="">Todas las categorías</option>${categories.map(c=>`<option ${categoryFilter===c?"selected":""}>${c}</option>`).join("")}</select><select id="filter" aria-label="Filtrar movimientos">${[
    ["all", "Todos"],
    ["expense", "Gastos"],
    ["income", "Ingresos"],
  ]
    .map(
      ([v, l]) =>
        `<option value="${v}" ${filter === v ? "selected" : ""}>${l}</option>`,
    )
    .join(
      "",
    )}</select></div></div><p aria-live="polite">Gastos · ${subtotal("expense")}　 Ingresos · ${subtotal("income")}</p>${matches.length?list(matches.sort((a,b)=>b.date.localeCompare(a.date))):"Sin movimientos para esta selección."}</article>`;
}
function reports() {
  return `<article class="panel"><div class="panel-heading"><div><h2>Reporte semanal</h2><p>Semanas de lunes a domingo. Elige cualquier día de la semana.</p></div><input type="date" id="week" value="${today()}" aria-label="Fecha de la semana"></div><div id="report-data">${reportData(today())}</div><button class="primary" id="export">↓ Descargar Excel con gráfico</button><p class="privacy-note">El archivo Excel incluye resumen, movimientos, categorías y un gráfico de gastos listo para compartir.</p></article>`;
}
function reportData(date) {
  const range = weekRange(date),
    rows = weeklyRows(state, date),
    spent = rows
      .filter((t) => t.type === "expense")
      .reduce(sumCents, 0) / 100,
    income = rows
      .filter((t) => t.type === "income")
      .reduce(sumCents, 0) / 100;
  return `<div class="report-range">${dateLabel(range.start)} — ${dateLabel(range.end)}</div><div class="report-stats"><div><small>Ingresos</small><b>${money(income)}</b></div><div><small>Gastos</small><b>${money(spent)}</b></div><div><small>Balance de la semana</small><b>${money((cents(income) - cents(spent)) / 100)}</b></div></div>${categoryChart({ spent, byCategory: categories.map((category) => ({ category, amount: rows.filter((t) => t.type === "expense" && t.category === category).reduce(sumCents, 0) / 100 })) })}`;
}
function updateReport() {
  const date = document.querySelector("#week").value;
  if (date) document.querySelector("#report-data").innerHTML = reportData(date);
}
function openDialog(html) {
  const d = document.querySelector("#dialog");
  d.innerHTML = html;
  const viewport = window.visualViewport;
  const fit = () => {
    d.style.top = (viewport?.offsetTop ?? 0) + "px";
    d.style.setProperty("--visible-height", (viewport?.height ?? innerHeight) + "px");
  };
  fit();
  viewport?.addEventListener("resize", fit);
  viewport?.addEventListener("scroll", fit);
  d.addEventListener("close", () => {
    viewport?.removeEventListener("resize", fit);
    viewport?.removeEventListener("scroll", fit);
  }, { once: true });
  d.showModal();
  d.querySelector("[data-close]")?.addEventListener("click", () => d.close());
}
function readAmount(input, initial = false) {
  const amount = parseMoney(input.value, initial);
  if (!Number.isFinite(amount)) {
    input.setCustomValidity(initial
      ? "Usa hasta dos decimales y un saldo entre −1 y 1 billón."
      : "Ingresa un importe entre 0,01 y 999999999 sin separar miles. Ejemplo: 3,49.");
    input.oninput = () => input.setCustomValidity("");
    input.reportValidity();
  }
  return amount;
}

function movement() {
  openDialog(
    `<form id="movement-form"><div class="panel-heading"><h2>Nuevo movimiento</h2><button type="button" class="delete" data-close aria-label="Cerrar">×</button></div><label>Tipo<select name="type" aria-label="Tipo"><option value="expense">Gasto</option><option value="income">Ingreso</option></select></label><label>Importe (${state.currency})<input name="amount" type="text" inputmode="decimal" autocomplete="off" required placeholder="0,00" autofocus></label><div class="form-grid"><label>Ítem<input name="item" maxlength="120" placeholder="Huevos"></label><label>Cantidad<input name="quantity" type="number" step="0.001" min="0.001" max="1000000000" placeholder="3"></label></div><label>Descripción<input name="note" maxlength="120" placeholder="Ej. Compra del supermercado"></label><div class="form-grid"><label>Categoría<select name="category" aria-label="Categoría">${categories.map((c) => `<option>${c}</option>`).join("")}</select></label><label>Fecha<input name="date" type="date" required value="${today()}" max="${today()}"></label></div><button class="primary wide">Guardar movimiento</button></form>`,
  );
  document.querySelector("#movement-form").onsubmit = async (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    const t = {
      id: crypto.randomUUID(),
      type: f.get("type"),
      amount: readAmount(e.target.elements.amount),
      ...(f.get("item").trim() && {item:f.get("item").trim()}),
      ...(f.get("quantity") && {quantity:Number(f.get("quantity"))}),
      note: f.get("note").trim(),
      category: f.get("category"),
      date: f.get("date"),
    };
    if (!validTransaction(t)) return;
    if (await save({ ...state, transactions: [...state.transactions, t] })) {
      document.querySelector("#dialog").close();
      month = t.date.slice(0, 7);
      render();
      toast("Movimiento guardado");
    }
  };
}
function remove(id) {
  openDialog(
    '<h2>¿Eliminar este movimiento?</h2><p>El saldo se actualizará. Esta acción no se puede deshacer.</p><div class="dialog-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" id="confirm-delete">Eliminar</button></div>',
  );
  document.querySelector("#confirm-delete").onclick = async () => {
    if (
      await save({
        ...state,
        transactions: state.transactions.filter((t) => t.id !== id),
      })
    ) {
      document.querySelector("#dialog").close();
      render();
      toast("Movimiento eliminado");
    }
  };
}
function settings() {
  return `<article class="panel settings-panel"><h2>Configura tu bolsillo</h2><form id="settings-form">${appearance(state.plan)}<label>Tema<select name="theme"><option value="light">Blanco y morado</option><option value="night" ${state.plan?.theme==="night"?"selected":""}>Negro y azul</option></select></label><label>Moneda<select name="currency" aria-label="Moneda">${["EUR", "CLP", "MXN", "USD", "COP", "ARS", "PEN"].map((c) => `<option ${c === state.currency ? "selected" : ""}>${c}</option>`).join("")}</select></label><p class="privacy-note">Cambiar la moneda cambia la etiqueta; no convierte los importes existentes.</p><label>Saldo inicial<input name="initialBalance" type="text" inputmode="decimal" required value="${state.initialBalance}"></label><p class="privacy-note">El dinero que tenías antes del primer movimiento. Tu saldo actual suma ingresos y resta gastos.</p>${planFields()}<button class="primary">Guardar ajustes</button></form></article><article class="panel settings-panel"><h2>Tus datos</h2><p>Tus movimientos se guardan en tu cuenta y están disponibles al iniciar sesión desde otros dispositivos. Pulsa ↻ para traer los cambios recientes. Descarga una copia de seguridad regularmente.</p><div class="dialog-actions"><button class="secondary" id="backup">↓ Copia de seguridad</button><label class="secondary import-label">↑ Restaurar copia<input type="file" id="restore" accept="application/json,.json"></label></div><p class="privacy-note">En Safari del iPhone puedes usar Compartir → Añadir a pantalla de inicio cuando la aplicación esté publicada con HTTPS.</p></article>`;
}
async function saveSettings(e) {
  e.preventDefault();
  const {accent,font,backdrop}=Object.fromEntries(new FormData(e.target));
  const plan = {accent,font,backdrop,theme:e.target.elements.theme.value, until:e.target.elements.until.value,
    reserves:[], budgets:{}};
  for (const row of e.target.querySelectorAll(".reserve")) {
    const name = row.querySelector("[name=goal]").value.trim();
    const amount = readAmount(row.querySelector("[name=reserved]"));
    if (!name || !Number.isFinite(amount)) return;
    plan.reserves.push({name,amount});
  }
  for (const input of e.target.querySelectorAll("[data-budget]")) {
    if (!input.value.trim()) continue;
    const amount = readAmount(input);
    if (!Number.isFinite(amount)) return;
    plan.budgets[input.dataset.budget] = amount;
  }
  if (!validPlan(plan)) return toast("Revisa la fecha y las reservas (máximo 100).");
  const f = new FormData(e.target),
    initialBalance = readAmount(e.target.elements.initialBalance, true);
  if (
    Number.isFinite(initialBalance) &&
    (await save({ ...state, plan, initialBalance, currency: f.get("currency") }))
  ) {
    render();
    toast("Ajustes guardados");
  }
}
function download(content, type, name) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function backup() {
  download(
    JSON.stringify(state, null, 2),
    "application/json",
    `mi-bolsillo-${today()}.json`,
  );
}
async function restore(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 5000000) throw Error();
    const data = JSON.parse(await file.text());
    if (
      !["EUR", "CLP", "MXN", "USD", "COP", "ARS", "PEN"].includes(
        data.currency,
      ) ||
      !validPlan(data.plan) || !Number.isFinite(data.initialBalance) ||
      !Array.isArray(data.transactions) ||
      !data.transactions.every(
        (t) => validTransaction(t) && typeof t.id === "string",
      ) ||
      new Set(data.transactions.map((t) => t.id)).size !==
        data.transactions.length
    )
      throw Error();
    openDialog(
      '<h2>¿Restaurar esta copia?</h2><p>Reemplazará todos los movimientos y ajustes actuales.</p><div class="dialog-actions"><button class="secondary" data-close>Cancelar</button><button class="primary" id="confirm-restore">Restaurar</button></div>',
    );
    document.querySelector("#confirm-restore").onclick = async () => {
      if (await save({...data, plan:data.plan ?? state.plan})) {
        document.querySelector("#dialog").close();
        render();
        toast("Copia restaurada");
      }
    };
  } catch {
    toast("La copia no es válida. Selecciona un archivo de Mi bolsillo.");
  }
  e.target.value = "";
}
async function exportExcel() {
  const date = document.querySelector("#week").value;
  if (!date) return;
  const rows = weeklyRows(state, date),
    range = weekRange(date);
  if (!rows.length) {
    toast("Esta semana aún no tiene movimientos para exportar.");
    return;
  }
  const spent = rows
      .filter((t) => t.type === "expense")
      .reduce(sumCents, 0) / 100,
    income = rows
      .filter((t) => t.type === "income")
      .reduce(sumCents, 0) / 100;
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  wb.creator = "Mi bolsillo";
  const summary = wb.addWorksheet("Resumen");
  summary.addRows([
    ["Reporte semanal", range.start, range.end],
    ["Moneda", state.currency],
    ["Ingresos", income],
    ["Gastos", spent],
    ["Balance semanal", (cents(income) - cents(spent)) / 100],
  ]);
  summary.columns = [{ width: 25 }, { width: 20 }, { width: 20 }];
  const ws = wb.addWorksheet("Movimientos");
  ws.addRows([
    [
      "Fecha",
      "Tipo",
      "Categoría",
      "Descripción",
      `Importe (${state.currency})`, "Ítem", "Cantidad", "Precio unitario",
    ],
    ...rows.map((t) => [
      t.date,
      t.type === "income" ? "Ingreso" : "Gasto",
      t.type === "income" ? "Ingreso" : t.category,
      t.note,
      t.amount, t.item??"", t.quantity??"", t.quantity?t.amount/t.quantity:"",
    ]),
  ]);
  ws.columns = [
    { width: 15 },
    { width: 15 },
    { width: 20 },
    { width: 42 },
    { width: 23 }, {width:30},{width:15},{width:22},
  ];
  const sums = categories.map((c) => [
    c,
    rows
      .filter((t) => t.type === "expense" && t.category === c)
      .reduce(sumCents, 0) / 100,
  ]);
  const categorySheet = wb.addWorksheet("Categorías");
  categorySheet.addRows([["Categoría", `Gastos (${state.currency})`], ...sums]);
  categorySheet.columns = [{ width: 24 }, { width: 24 }];
  for (const sheet of wb.worksheets) {
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF8B7CF6" },
    };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
  }
  const max = Math.max(...sums.map((s) => s[1]), 1);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="530" viewBox="0 0 900 530"><rect width="900" height="530" fill="#f7f8fa"/><g font-family="Arial" fill="#283349"><text x="40" y="50" font-size="26">Mi bolsillo · Gastos por categoría</text><text x="40" y="80" font-size="16">${range.start} — ${range.end} · ${state.currency}</text>${sums.map(([c, n], i) => `<text x="40" y="${130 + i * 50}" font-size="16">${c}</text><rect x="180" y="${111 + i * 50}" width="${(n / max) * 490}" height="28" rx="5" fill="${colors[i]}"/><text x="${195 + (n / max) * 490}" y="${130 + i * 50}" font-size="14">${escape(money(n))}</text>`).join("")}</g></svg>`;
  try {
    const image = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    try {
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = 900;
      canvas.height = 530;
      canvas.getContext("2d").drawImage(image, 0, 0);
      const imageId = wb.addImage({
        base64: canvas.toDataURL("image/png"),
        extension: "png",
      });
      wb.addWorksheet("Gráfico").addImage(imageId, {
        tl: { col: 0, row: 0 },
        ext: { width: 900, height: 530 },
      });
    } finally {
      URL.revokeObjectURL(url);
    }
    download(
      await wb.xlsx.writeBuffer(),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      `mi-bolsillo-${range.start}.xlsx`,
    );
    toast("Excel generado con resumen, movimientos, categorías y gráfico.");
  } catch {
    toast("No se pudo generar el reporte. Inténtalo de nuevo.");
  }
}
refresh();

function reserveRow(r = {}) {
  return `<div class="reserve"><label>Objetivo<input name="goal" required pattern=".*\\S.*" maxlength="60" placeholder="Viaje" value="${escape(r.name ?? "")}"></label>
    <label>Importe<input name="reserved" inputmode="decimal" required value="${r.amount ?? ""}"></label>
    <button type="button" class="text-button" data-release>Liberar</button></div>`;
}

function planFields() {
  const plan = state.plan;
  return `<h2>Sugerencia diaria</h2>
    <label>Quiero que el dinero me dure hasta<input type="date" name="until" value="${plan?.until || ""}"></label>
    <p class="privacy-note">Si la fecha ya pasó o queda vacía, usamos el fin del mes. Contamos hoy y el último día.</p>
    <h2>Reservas de saldo</h2>
    <p class="privacy-note">Aparta dinero sin registrar un gasto. Para usarlo, reduce o libera la reserva y guarda los ajustes.</p>
    <div id="reserves">${(plan?.reserves ?? []).map(reserveRow).join("")}</div>
    <button type="button" class="secondary" id="new-reserve">+ Añadir reserva</button>
    <h2>Presupuestos mensuales</h2>
    <p class="privacy-note">Referencias por categoría para cada mes. No descuentan dinero del saldo. Deja en blanco para quitar una referencia.</p>
    <div class="form-grid">${categories.map(c=>`<label>${c}<input inputmode="decimal" data-budget="${c}" value="${plan?.budgets[c] ?? ""}"></label>`).join("")}</div>`;
}

function planning() {
  const d = suggestion(state);
  const message = d.remaining < 0 ? `Hoy gastaste ${money(-d.remaining)} más de lo presupuestado.`
    : d.remaining === 0 ? (d.daily ? "Hoy gastaste justo lo presupuestado." : "Hoy no queda saldo libre para repartir.")
    : d.spent ? `Hoy te quedan ${money(d.remaining)} de la sugerencia diaria.`
    : `Hoy podrías gastar ${money(d.daily)}.`;
  const rows = comparisons(state,month);
  const isCurrent = month === today().slice(0,7);
  const details = rows.filter(r=>r.amount || r.prior || r.budget).map(r=>{
    const variation = r.change === null ? "Sin gasto previo para comparar" :
      r.change === 0 ? "Sin variación" :
      Math.abs(r.change).toLocaleString("es",{maximumFractionDigits:1})+" % "+(r.change>0?"más":"menos");
    const extra = r.budget ? cents(r.amount) - cents(r.budget) : null;
    const info = !r.budget ? "" : extra > 0 ? `Superaste el presupuesto en ${money(extra/100)}.` :
      extra === 0 ? "Alcanzaste el presupuesto." :
      (r.fast ? "Vas por encima del ritmo previsto. " : "") + `Quedan ${money(-extra/100)} de ${money(r.budget)}.`;
    return `<div class="compare"><b>${r.category} · ${money(r.amount)}</b>
      <span class="${r.change>0?"notice":""}">${variation} (antes ${money(r.prior)})</span>
      ${info?`<small class="${extra>=0 || r.fast?"notice":""}">${info}</small>`:""}</div>`;
  }).join("");
  return `${isCurrent?`<article class="panel guide">
    <div class="panel-heading"><h2>Sugerencia diaria</h2><button class="text-button" data-tab="settings">Ajustar</button></div>
    <strong class="${d.remaining<0?"notice":""}">${message}</strong>
    <p>Referencia de hoy: ${money(d.daily)}. Gastos de hoy: ${money(d.spent)}.</p>
    <p>Saldo libre: <b>${money(d.free)}</b>. Reservado: ${money(d.reserved)}. <button class="text-button" data-tab="settings" data-target="#new-reserve">Reservar saldo</button></p>
    ${(state.plan?.reserves??[]).map(r=>`<p>${escape(r.name)} · ${money(r.amount)}</p>`).join("")}
    <small>Hasta el ${d.end.split("-").reverse().join("/")}, contando hoy (${d.days} ${d.days===1?"día":"días"}). Puedes seguir registrando gastos.</small>
    </article>`:""}
    ${details && month <= today().slice(0,7)?`<article class="panel guide"><h2>Comparación por categoría</h2>
      <p>${isCurrent?`Del 1 al ${rows[0].day} frente al 1 al ${rows[0].priorDay} del mes anterior.`:"Frente al mes anterior completo."}</p>${details}</article>`:""}`;
}
