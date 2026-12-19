import express from "express";
import { DatabaseSync } from "node:sqlite";
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { validTransaction, validPlan } from "../src/model.js";
const scrypt = promisify(scryptCallback);
const currencies = ["EUR", "CLP", "MXN", "USD", "COP", "ARS", "PEN"];
export function createApp({
  dataDir = process.env.DATA_DIR || "data",
  secure = process.env.NODE_ENV === "production",
} = {}) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path.join(dataDir, "bolsillo.sqlite"));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT NOT NULL UNIQUE,password TEXT NOT NULL,salt TEXT NOT NULL,state TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user_id INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);`);
  const app = express();
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy":
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
    });
    if (secure) res.set("Strict-Transport-Security", "max-age=31536000");
    next();
  });
  // Only serve the four local OCR assets. WebAssembly is limited to the worker.
  for (const [file,source] of Object.entries({
    "worker.min.js":"tesseract.js/dist/worker.min.js",
    "tesseract-core-lstm.wasm.js":"tesseract.js-core/tesseract-core-lstm.wasm.js",
    ...Object.fromEntries(["deu","spa"].map(lang=>[lang+".traineddata.gz",
      "@tesseract.js-data/"+lang+"/4.0.0_best_int/"+lang+".traineddata.gz"]))
  })) app.get("/ocr/"+file, (req,res)=>{
    res.set("Content-Security-Policy","default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'");
    res.sendFile(path.resolve("node_modules",source));
  });
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!["GET", "HEAD"].includes(req.method)) {
      const origin = req.get("origin");
      if (origin) {
        try {
          if (new URL(origin).host !== req.get("host"))
            return res.status(403).json({ error: "Origen no permitido" });
        } catch {
          return res.status(403).json({ error: "Origen no permitido" });
        }
      }
      if (!req.is("application/json"))
        return res.status(415).json({ error: "Se requiere JSON" });
    }
    next();
  });
  app.use(express.json({ limit: "5mb" }));
  const attempts = new Map();
  function rate(req, res, next) {
    const now = Date.now(),
      ip = req.socket.remoteAddress;
    const item = attempts.get(ip) || { count: 0, until: now + 600000 };
    if (item.until < now) {
      item.count = 0;
      item.until = now + 600000;
    }
    item.count++;
    attempts.set(ip, item);
    if (attempts.size > 10000)
      for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
    if (item.count > 20)
      return res
        .status(429)
        .json({ error: "Demasiados intentos. Espera 10 minutos." });
    next();
  }
  const hash = (token) => createHash("sha256").update(token).digest("hex");
  function auth(req, res, next) {
    const token = req.headers.cookie
      ?.split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith("bolsillo_session="))
      ?.slice(17);
    if (!token)
      return res.status(401).json({ error: "Inicia sesión para continuar." });
    const session = db
      .prepare("SELECT user_id FROM sessions WHERE token=? AND expires>?")
      .get(hash(token), Date.now());
    if (!session)
      return res
        .status(401)
        .json({ error: "Tu sesión ha caducado. Inicia sesión." });
    req.user = db
      .prepare("SELECT id,email,state,revision FROM users WHERE id=?")
      .get(session.user_id);
    req.sessionHash = hash(token);
    next();
  }
  function session(res, id) {
    db.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now());
    const token = randomBytes(32).toString("hex");
    db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
      hash(token),
      id,
      Date.now() + 7 * 86400000,
    );
    res.cookie("bolsillo_session", token, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      maxAge: 7 * 86400000,
      path: "/",
    });
  }
  app.post("/api/register", rate, async (req, res) => {
    const email = String(req.body.email || "")
        .trim()
        .toLowerCase(),
      password = req.body.password;
    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.length > 254 ||
      typeof password !== "string" ||
      password.length < 10 ||
      password.length > 128
    )
      return res
        .status(400)
        .json({
          error:
            "Usa un correo válido y una contraseña de 10 a 128 caracteres.",
        });
    const salt = randomBytes(16).toString("hex"),
      digest = (await scrypt(password, salt, 64)).toString("hex");
    try {
      const result = db
        .prepare(
          "INSERT INTO users(email,password,salt,state) VALUES (?,?,?,?)",
        )
        .run(
          email,
          digest,
          salt,
          JSON.stringify({
            currency: "EUR",
            initialBalance: 0,
            transactions: [],
          }),
        );
      session(res, Number(result.lastInsertRowid));
      res.status(201).json({ email });
    } catch (e) {
      if (e.code?.startsWith("ERR_SQLITE"))
        return res
          .status(409)
          .json({
            error:
              "No se pudo crear la cuenta. Si ya tienes una, inicia sesión.",
          });
      throw e;
    }
  });
  app.post("/api/login", rate, async (req, res) => {
    const email = String(req.body.email || "")
        .trim()
        .toLowerCase(),
      password = req.body.password;
    if (typeof password !== "string" || password.length > 128)
      return res.status(400).json({ error: "Credenciales no válidas" });
    const user = db.prepare("SELECT * FROM users WHERE email=?").get(email);
    const digest = await scrypt(password, user?.salt || "dummy-login-salt", 64);
    if (!user || !timingSafeEqual(digest, Buffer.from(user.password, "hex")))
      return res
        .status(401)
        .json({ error: "Correo o contraseña incorrectos." });
    session(res, user.id);
    res.json({ email: user.email });
  });
  app.get("/api/state", auth, (req, res) =>
    res.json({
      state: JSON.parse(req.user.state),
      revision: req.user.revision,
      email: req.user.email,
    }),
  );
  app.put("/api/state", auth, (req, res) => {
    const { state, revision } = req.body;
    if (
      !state || !validPlan(state.plan) ||
      !currencies.includes(state.currency) ||
      !Number.isFinite(state.initialBalance) ||
      Math.abs(state.initialBalance) > 1e12 ||
      !Array.isArray(state.transactions) ||
      state.transactions.length > 20000 ||
      !state.transactions.every(
        (t) =>
          validTransaction(t) &&
          t.amount <= 1e9 &&
          typeof t.id === "string" &&
          /^[\w-]{1,80}$/.test(t.id),
      ) ||
      new Set(state.transactions.map((t) => t.id)).size !==
        state.transactions.length
    )
      return res.status(400).json({ error: "Datos no válidos." });
    if (!Number.isInteger(revision))
      return res.status(400).json({ error: "Versión no válida" });
    const plan = state.plan ?? JSON.parse(req.user.state).plan;
    const clean = {
      ...(plan && { plan: {
        accent:plan.accent, font:plan.font, backdrop:plan.backdrop, theme: plan.theme, until: plan.until, budgets: plan.budgets,
        reserves: plan.reserves.map(({name,amount}) => ({name,amount})),
      }}),
      currency: state.currency,
      initialBalance: state.initialBalance,
      transactions: state.transactions.map(
        ({ id, type, amount, note, category, date, item, quantity }) => ({
          item, quantity,
          id,
          type,
          amount,
          note,
          category,
          date,
        }),
      ),
    };
    const result = db
      .prepare(
        "UPDATE users SET state=?,revision=revision+1 WHERE id=? AND revision=?",
      )
      .run(JSON.stringify(clean), req.user.id, revision);
    if (!result.changes)
      return res
        .status(409)
        .json({
          error: "Hay cambios en otro dispositivo. Actualiza antes de guardar.",
        });
    res.json({ revision: revision + 1 });
  });
  app.post("/api/logout", auth, (req, res) => {
    db.prepare("DELETE FROM sessions WHERE token=?").run(req.sessionHash);
    res.clearCookie("bolsillo_session", {
      path: "/",
      secure,
      httpOnly: true,
      sameSite: "lax",
    });
    res.json({ ok: true });
  });
  app.get("/api/health", (req, res) => res.json({ ok: true }));
  app.use(express.static(path.resolve("dist")));
  app.use((err, req, res, next) => {
    if (err instanceof SyntaxError || err.type === "entity.too.large")
      return res.status(400).json({ error: "Solicitud no válida." });
    console.error("Error de servidor:", err.code || err.name);
    res.status(500).json({ error: "No se pudo completar la operación." });
  });
  return { app, db };
}
