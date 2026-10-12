import { test, expect } from "@playwright/test";
import ExcelJS from "exceljs";
test("flujo móvil: cuenta, ingresos, gasto, saldo, Excel y sincronización", async ({
  page,
  browser,
}) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page
    .getByRole("button", { name: "¿Primera vez? Crea tu cuenta" })
    .click();
  const email = `iphone-${Date.now()}@example.com`;
  await page.getByLabel("Correo electrónico").fill(email);
  await page.getByLabel("Contraseña").fill("example-password-123");
  await page.getByRole("button", { name: "Crear cuenta", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Cada gasto cuenta." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Nuevo movimiento" }).click();
  await page.getByLabel("Tipo", { exact: true }).selectOption("income");
  await page.getByLabel("Importe (EUR)").fill("1000");
  await page.getByLabel("Descripción").fill("Nómina");
  await page.getByRole("button", { name: "Guardar movimiento" }).click();
  await expect(page.locator(".balance strong")).toContainText("1000");
  await page.getByRole("button", { name: "Nuevo movimiento" }).click();
  await page.getByLabel("Importe (EUR)").fill("25.50");
  await page.getByLabel("Descripción").fill("Supermercado");
  await page
    .getByLabel("Categoría", { exact: true })
    .selectOption("Alimentación");
  await page.getByRole("button", { name: "Guardar movimiento" }).click();
  await expect(page.locator(".balance strong")).toContainText("974,50");
  await expect(page.getByText("Supermercado", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "/tmp/bolsillo-mobile.png", fullPage: true });
  await page
    .locator(".mobile-nav")
    .getByRole("button", { name: "Reportes" })
    .click();
  const event = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Descargar Excel con gráfico" })
    .click();
  const download = await event;
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(await download.path());
  expect(workbook.worksheets.map((s) => s.name)).toEqual([
    "Resumen",
    "Movimientos",
    "Categorías",
    "Gráfico",
  ]);
  expect(workbook.getWorksheet("Movimientos").rowCount).toBe(3);
  expect(workbook.getWorksheet("Gráfico").getImages()).toHaveLength(1);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
  });
  const second = await context.newPage();
  await second.goto("/");
  await second.getByLabel("Correo electrónico").fill(email);
  await second.getByLabel("Contraseña").fill("example-password-123");
  await second
    .getByRole("button", { name: "Iniciar sesión", exact: true })
    .click();
  await expect(second.locator(".balance strong")).toContainText("974,50");
  await second.screenshot({
    path: "/tmp/bolsillo-desktop.png",
    fullPage: true,
  });
  await second.getByRole("button", { name: "Eliminar Supermercado" }).click();
  await second.getByRole("button", { name: "Eliminar", exact: true }).click();
  await expect(second.locator(".balance strong")).toContainText("1000");
  await page.getByRole("button", { name: "Actualizar datos" }).click();
  await page
    .locator(".mobile-nav")
    .getByRole("button", { name: "Resumen" })
    .click();
  await expect(page.locator(".balance strong")).toContainText("1000");
  await page.getByRole("button", { name: "Salir", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Iniciar sesión", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await context.close();
});
