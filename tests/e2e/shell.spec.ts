import { test, expect } from "@playwright/test";
test("sandbox shell, navigation and unknown route", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Centro de operaciones" }),
  ).toBeVisible();
  await expect(
    page.getByText("SANDBOX · Datos sintéticos · Sin conexiones reales"),
  ).toBeVisible();
  await page.getByRole("link", { name: "projects", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Inventario CMDB" }),
  ).toBeVisible();
  const res = await page.goto("/not-a-section");
  expect(res?.status()).toBe(404);
});

test("sandbox onboarding wizard reviews permissions before creating draft", async ({
  page,
}) => {
  const tenant = "10000000-0000-0000-0000-000000000001";
  let submitted: unknown;
  await page.route("**/api/cmdb/**", async (route) => {
    if (route.request().method() === "POST") {
      submitted = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        json: { state: "draft", health: "unknown" },
      });
    } else {
      await route.fulfill({
        json: {
          projects: [],
          environments: [],
          services: [],
          dependencies: [],
          onboarding: [],
        },
      });
    }
  });
  await page.goto("/projects");
  await page.getByLabel("Organización (UUID)").fill(tenant);
  await page.getByRole("button", { name: "Consultar", exact: true }).click();
  await page.getByLabel("Proyecto UUID").fill(tenant);
  await page.getByLabel("Ambiente UUID").fill(tenant);
  await page.getByRole("button", { name: "Revisar permisos" }).click();
  await expect(
    page.getByText(
      "Descubrir, comprobar y sincronizar fixtures de solo lectura.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Guardar borrador" }).click();
  await expect
    .poll(() => submitted)
    .toEqual({
      kind: "integration",
      action: "create",
      projectId: tenant,
      environmentId: tenant,
      adapter: "sandbox",
    });
});

test("Volantius templates are planning data, not operational metrics", async ({
  page,
}) => {
  await page.goto("/overview");
  await expect(
    page.getByRole("heading", {
      name: "Plantillas de planificación (sin conexiones reales)",
    }),
  ).toBeVisible();
  for (const name of [
    "QSS",
    "TAVORA",
    "VINCLEA",
    "BARBETHEUS",
    "AULENTIS",
    "KERN",
  ])
    await expect(page.getByText(name, { exact: true })).toBeVisible();
  await expect(
    page.getByText("Desconocido · sin integrar · titularidad no verificada"),
  ).toHaveCount(6);
  await expect(page.getByText("Sin datos", { exact: true })).toHaveCount(2);
});
